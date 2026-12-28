import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId } from 'mongoose';
import moment from 'moment';
import {
	DashboardStats,
	RecentOrder,
	StatCount,
	StatPoint,
	TopCustomer,
	TopProduct,
	TopSeller,
} from '../../libs/dto/statistic/statistic';
import { StatisticInput } from '../../libs/dto/statistic/statistic.input';
import { hiddenPaymentStatuses, OrderStatus } from '../../libs/enums/order.enum';
import { MemberStatus, MemberType } from '../../libs/enums/member.enum';
import { ProductStatus } from '../../libs/enums/product.enum';
import { ReviewStatus } from '../../libs/enums/review.enum';
import { InquiryStatus } from '../../libs/enums/inquiry.enum';
import { T } from '../../libs/types/common';
import { LOW_STOCK_LIMIT, percentChange, roundMoney, shapeIntoMongoObjectId } from '../../libs/config';

@Injectable()
export class StatisticService {
	constructor(
		@InjectModel('Order') private readonly orderModel: Model<T>,
		@InjectModel('Member') private readonly memberModel: Model<T>,
		@InjectModel('Product') private readonly productModel: Model<T>,
		@InjectModel('Review') private readonly reviewModel: Model<T>,
		@InjectModel('Inquiry') private readonly inquiryModel: Model<T>,
		@InjectModel('Follow') private readonly followModel: Model<T>,
	) {}

	public async getAdminDashboard(input: StatisticInput): Promise<DashboardStats> {
		const stats = await this.buildDashboard({}, {}, input.days);
		const start = this.periodStart(input.days);

		const [buyers, newBuyers, sellers, pendingSellers, newInquiries, topSellers] = await Promise.all([
			this.memberModel.countDocuments({ memberType: MemberType.USER }).exec(),
			this.memberModel.countDocuments({ memberType: MemberType.USER, createdAt: { $gte: start } }).exec(),
			this.memberModel.countDocuments({ memberType: MemberType.SELLER, memberStatus: MemberStatus.ACTIVE }).exec(),
			this.memberModel.countDocuments({ memberType: MemberType.SELLER, memberStatus: MemberStatus.PENDING }).exec(),
			this.inquiryModel.countDocuments({ inquiryStatus: InquiryStatus.NEW }).exec(),
			this.getTopSellers(start),
		]);

		return { ...stats, buyers, newBuyers, sellers, pendingSellers, newInquiries, topSellers };
	}

	public async getSellerDashboard(sellerId: ObjectId, input: StatisticInput): Promise<DashboardStats> {
		const memberId = shapeIntoMongoObjectId(sellerId);
		const stats = await this.buildDashboard({ sellerId: memberId }, { memberId: memberId }, input.days);
		const [notRepliedReviews, followers, newFollowers] = await Promise.all([
			this.reviewModel
				.countDocuments({ sellerId: memberId, reviewStatus: ReviewStatus.ACTIVE, reviewReply: { $in: [null, ''] } })
				.exec(),
			this.followModel.countDocuments({ followingId: memberId }).exec(),
			this.followModel
				.countDocuments({ followingId: memberId, createdAt: { $gte: this.periodStart(input.days) } })
				.exec(),
		]);

		return { ...stats, notRepliedReviews, followers, newFollowers };
	}

	/** shared by both dashboards: orderMatch limits orders, productMatch limits products **/
	private async buildDashboard(orderMatch: T, productMatch: T, days: number): Promise<DashboardStats> {
		const start = this.periodStart(days);
		const previousStart = moment(start).subtract(days, 'days').toDate();
		// card orders that were never paid are not orders yet
		orderMatch = { ...orderMatch, paymentStatus: { $nin: hiddenPaymentStatuses } };
		const counted = { ...orderMatch, orderStatus: { $ne: OrderStatus.CANCELLED } };
		const reviewMatch: T = { reviewStatus: ReviewStatus.ACTIVE };
		if (orderMatch.sellerId) reviewMatch.sellerId = orderMatch.sellerId;
		const activeProducts = { ...productMatch, productStatus: ProductStatus.ACTIVE };

		const [current, previous, daily, statusCounts, paymentCounts, topProducts, categoryShare, reviewStat] =
			await Promise.all([
				this.sumOrders({ ...counted, createdAt: { $gte: start } }),
				this.sumOrders({ ...counted, createdAt: { $gte: previousStart, $lt: start } }),
				this.getDaily({ ...counted, createdAt: { $gte: start } }, start, days),
				this.countBy({ ...orderMatch, createdAt: { $gte: start } }, '$orderStatus'),
				this.countBy({ ...counted, createdAt: { $gte: start } }, '$paymentMethod'),
				this.getTopProducts({ ...counted, createdAt: { $gte: start } }),
				this.getCategoryShare({ ...counted, createdAt: { $gte: start } }),
				this.reviewModel
					.aggregate([
						{ $match: reviewMatch },
						{ $group: { _id: null, total: { $sum: 1 }, average: { $avg: '$reviewRating' } } },
					])
					.exec(),
			]);

		const lowStockMatch = { ...activeProducts, productStock: { $lte: LOW_STOCK_LIMIT } };
		const [products, lowStockProducts, outOfStockProducts, customerStats, topCustomers, recentOrders, lowStockList] =
			await Promise.all([
				this.productModel.countDocuments(activeProducts).exec(),
				this.productModel.countDocuments(lowStockMatch).exec(),
				this.productModel.countDocuments({ ...activeProducts, productStock: { $lte: 0 } }).exec(),
				this.getCustomerStats(counted, start),
				this.getTopCustomers({ ...counted, createdAt: { $gte: start } }),
				this.getRecentOrders(orderMatch),
				this.productModel
					.find(lowStockMatch, { productTitle: 1, productImages: 1, productStock: 1 })
					.sort({ productStock: 1 })
					.limit(5)
					.lean()
					.exec(),
			]);

		return {
			days: days,
			revenue: current.revenue,
			revenueChange: percentChange(current.revenue, previous.revenue),
			orders: current.orders,
			ordersChange: percentChange(current.orders, previous.orders),
			averageOrder: current.orders ? roundMoney(current.revenue / current.orders) : 0,
			products: products,
			lowStockProducts: lowStockProducts,
			outOfStockProducts: outOfStockProducts,
			...customerStats,
			topCustomers: topCustomers,
			recentOrders: recentOrders,
			reviews: reviewStat[0]?.total ?? 0,
			averageRating: Math.round((reviewStat[0]?.average ?? 0) * 10) / 10,
			daily: daily,
			statusCounts: statusCounts,
			paymentCounts: paymentCounts,
			categoryShare: categoryShare,
			topProducts: topProducts,
			lowStockList: lowStockList.map((ele: T) => ({
				_id: String(ele._id),
				productTitle: ele.productTitle,
				productImage: ele.productImages?.[0],
				productStock: ele.productStock,
			})),
		};
	}

	/** first day of the period, today included **/
	private periodStart(days: number): Date {
		return moment()
			.utc()
			.startOf('day')
			.subtract(days - 1, 'days')
			.toDate();
	}

	private async sumOrders(match: T): Promise<{ revenue: number; orders: number }> {
		const result = await this.orderModel
			.aggregate([{ $match: match }, { $group: { _id: null, revenue: { $sum: '$orderTotal' }, orders: { $sum: 1 } } }])
			.exec();
		return { revenue: roundMoney(result[0]?.revenue ?? 0), orders: result[0]?.orders ?? 0 };
	}

	/** every day of the period is returned, days without orders get zero **/
	private async getDaily(match: T, start: Date, days: number): Promise<StatPoint[]> {
		const result: T[] = await this.orderModel
			.aggregate([
				{ $match: match },
				{
					$group: {
						_id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
						revenue: { $sum: '$orderTotal' },
						orders: { $sum: 1 },
					},
				},
			])
			.exec();
		const byDate = new Map(result.map((ele) => [ele._id, ele]));

		return Array.from({ length: days }, (_, index) => {
			const date = moment(start).utc().add(index, 'days').format('YYYY-MM-DD');
			const found = byDate.get(date);
			return { date, revenue: roundMoney(found?.revenue ?? 0), orders: found?.orders ?? 0 };
		});
	}

	private async countBy(match: T, field: string): Promise<StatCount[]> {
		const result: T[] = await this.orderModel
			.aggregate([
				{ $match: match },
				{ $group: { _id: field, count: { $sum: 1 }, amount: { $sum: '$orderTotal' } } },
				{ $sort: { count: -1 } },
			])
			.exec();
		return result.map((ele) => ({ key: ele._id, count: ele.count, amount: roundMoney(ele.amount) }));
	}

	private async getTopProducts(match: T): Promise<TopProduct[]> {
		const result: T[] = await this.orderModel
			.aggregate([
				{ $match: match },
				{ $unwind: '$orderItems' },
				{
					$group: {
						_id: '$orderItems.productId',
						productTitle: { $first: '$orderItems.itemTitle' },
						productImage: { $first: '$orderItems.itemImage' },
						sold: { $sum: '$orderItems.itemQuantity' },
						revenue: { $sum: { $multiply: ['$orderItems.itemPrice', '$orderItems.itemQuantity'] } },
					},
				},
				{ $sort: { revenue: -1 } },
				{ $limit: 5 },
			])
			.exec();
		return result.map((ele) => ({
			_id: String(ele._id),
			productTitle: ele.productTitle,
			productImage: ele.productImage,
			sold: ele.sold,
			revenue: roundMoney(ele.revenue),
		}));
	}

	private async getCategoryShare(match: T): Promise<StatCount[]> {
		const result: T[] = await this.orderModel
			.aggregate([
				{ $match: match },
				{ $unwind: '$orderItems' },
				{
					$lookup: {
						from: 'products',
						localField: 'orderItems.productId',
						foreignField: '_id',
						as: 'product',
					},
				},
				{ $unwind: '$product' },
				{
					$lookup: {
						from: 'categories',
						localField: 'product.productCategoryId',
						foreignField: '_id',
						as: 'category',
					},
				},
				{ $unwind: '$category' },
				{
					$group: {
						_id: '$category.categoryName',
						count: { $sum: '$orderItems.itemQuantity' },
						amount: { $sum: { $multiply: ['$orderItems.itemPrice', '$orderItems.itemQuantity'] } },
					},
				},
				{ $sort: { amount: -1 } },
				{ $limit: 6 },
			])
			.exec();
		return result.map((ele) => ({ key: ele._id, count: ele.count, amount: roundMoney(ele.amount) }));
	}

	/** one checkout can make several orders, so visits are counted by orderGroupCode **/
	private async getCustomerStats(match: T, start: Date): Promise<{ customers: number; returningCustomers: number }> {
		const result: T[] = await this.orderModel
			.aggregate([
				{ $match: match },
				{ $group: { _id: '$memberId', groups: { $addToSet: '$orderGroupCode' }, last: { $max: '$createdAt' } } },
				{ $match: { last: { $gte: start } } },
				{
					$group: {
						_id: null,
						customers: { $sum: 1 },
						returning: { $sum: { $cond: [{ $gt: [{ $size: '$groups' }, 1] }, 1, 0] } },
					},
				},
			])
			.exec();
		const { customers = 0, returning = 0 } = result[0] ?? {};
		return { customers, returningCustomers: customers ? Math.round((returning / customers) * 1000) / 10 : 0 };
	}

	private async getTopCustomers(match: T): Promise<TopCustomer[]> {
		const result: T[] = await this.orderModel
			.aggregate([
				{ $match: match },
				{ $group: { _id: '$memberId', orders: { $sum: 1 }, revenue: { $sum: '$orderTotal' } } },
				{ $sort: { revenue: -1 } },
				{ $limit: 5 },
				{ $lookup: { from: 'members', localField: '_id', foreignField: '_id', as: 'member' } },
				{ $unwind: '$member' },
			])
			.exec();
		return result.map((ele) => ({
			_id: String(ele._id),
			memberFullName: ele.member.memberFullName,
			memberImage: ele.member.memberImage,
			orders: ele.orders,
			revenue: roundMoney(ele.revenue),
		}));
	}

	private async getRecentOrders(match: T): Promise<RecentOrder[]> {
		const list = await this.orderModel.find(match).sort({ createdAt: -1 }).limit(6).lean().exec();
		return list.map((ele: T) => ({
			_id: String(ele._id),
			orderCode: ele.orderCode,
			orderStatus: ele.orderStatus,
			paymentStatus: ele.paymentStatus,
			buyerName: `${ele.orderAddress.firstName} ${ele.orderAddress.lastName}`,
			items: ele.orderItems.reduce((sum: number, item: T) => sum + item.itemQuantity, 0),
			orderTotal: ele.orderTotal,
			createdAt: ele.createdAt,
		}));
	}

	private async getTopSellers(start: Date): Promise<TopSeller[]> {
		const result: T[] = await this.orderModel
			.aggregate([
				{
					$match: {
						orderStatus: { $ne: OrderStatus.CANCELLED },
						paymentStatus: { $nin: hiddenPaymentStatuses },
						createdAt: { $gte: start },
					},
				},
				{ $group: { _id: '$sellerId', orders: { $sum: 1 }, revenue: { $sum: '$orderTotal' } } },
				{ $sort: { revenue: -1 } },
				{ $limit: 5 },
				{ $lookup: { from: 'members', localField: '_id', foreignField: '_id', as: 'seller' } },
				{ $unwind: '$seller' },
			])
			.exec();
		return result.map((ele) => ({
			_id: String(ele._id),
			memberStoreName: ele.seller.memberStoreName ?? ele.seller.memberFullName,
			memberImage: ele.seller.memberImage,
			orders: ele.orders,
			revenue: roundMoney(ele.revenue),
		}));
	}
}
