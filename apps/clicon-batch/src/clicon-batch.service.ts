import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import moment from 'moment';
import { ProductLabel, ProductStatus } from '../../clicon-api/src/libs/enums/product.enum';
import { OrderStatus, PaymentStatus } from '../../clicon-api/src/libs/enums/order.enum';
import { T } from '../../clicon-api/src/libs/types/common';
import { PointService } from '../../clicon-api/src/components/point/point.service';
import { CouponService } from '../../clicon-api/src/components/coupon/coupon.service';
import { RANK_WEIGHTS, STALE_ORDER_HOURS } from './lib/config';

@Injectable()
export class CliconBatchService {
	constructor(
		@InjectModel('Product') private readonly productModel: Model<T>,
		@InjectModel('Order') private readonly orderModel: Model<T>,
		private pointService: PointService,
		private couponService: CouponService,
	) {}

	/** deals whose countdown is over go back to the normal price **/
	public async batchDeals(): Promise<number> {
		const result = await this.productModel
			.updateMany(
				{ productDealEndsAt: { $ne: null, $lte: new Date() } },
				[
					{
						$set: {
							productSalePrice: null,
							productDealEndsAt: null,
							productLabel: {
								$cond: [{ $in: ['$productLabel', [ProductLabel.BEST_DEAL, ProductLabel.SALE]] }, null, '$productLabel'],
							},
						},
					},
				],
				{ updatePipeline: true },
			)
			.exec();
		return result.modifiedCount;
	}

	/** one score from sales, likes, views and ratings for every active product **/
	public async batchProductRank(): Promise<number> {
		const result = await this.productModel
			.updateMany(
				{ productStatus: ProductStatus.ACTIVE },
				[
					{
						$set: {
							productRank: {
								$round: [
									{
										$add: [
											{ $multiply: ['$productSold', RANK_WEIGHTS.sold] },
											{ $multiply: ['$productLikes', RANK_WEIGHTS.likes] },
											{ $multiply: ['$productViews', RANK_WEIGHTS.views] },
											{ $multiply: ['$productRating', '$productReviews', RANK_WEIGHTS.ratingPerReview] },
										],
									},
									0,
								],
							},
						},
					},
				],
				{ updatePipeline: true },
			)
			.exec();
		return result.modifiedCount;
	}

	/**
	 * orders the seller never started packing are cancelled and their stock, points and coupon go back.
	 * A card payment becomes REFUND_PENDING: the API sends it back through the payment provider (settlePayments).
	 * Orders that wait for their payment are not touched, the API closes those too.
	 **/
	public async batchStaleOrders(): Promise<number> {
		const limit = moment().subtract(STALE_ORDER_HOURS, 'hours').toDate();
		const orders: T[] = await this.orderModel
			.find({
				orderStatus: OrderStatus.PLACED,
				paymentStatus: { $ne: PaymentStatus.PENDING },
				createdAt: { $lte: limit },
			})
			.lean()
			.exec();

		let cancelled = 0;
		for (const order of orders) {
			const set: T = { orderStatus: OrderStatus.CANCELLED, cancelledAt: new Date() };
			const refunded = order.paymentStatus === PaymentStatus.PAID;
			if (refunded) set.paymentStatus = PaymentStatus.REFUND_PENDING;
			const activity = {
				activityStatus: OrderStatus.CANCELLED,
				activityText:
					`Cancelled automatically: the seller did not confirm it within ${STALE_ORDER_HOURS} hours.` +
					(refunded ? ' Your payment is on its way back.' : ''),
				createdAt: new Date(),
			};

			// the status in the filter keeps a seller click and the batch from both changing the order
			const result = await this.orderModel
				.updateOne(
					{ _id: order._id, orderStatus: OrderStatus.PLACED, paymentStatus: order.paymentStatus },
					{ $set: set, $push: { orderActivities: activity } },
				)
				.exec();
			if (!result.modifiedCount) continue;

			for (const item of order.orderItems) await this.giveBackStock(item);
			await this.pointService.settleCancelled(order);
			await this.releaseGroupCoupon(order);
			cancelled++;
		}
		return cancelled;
	}

	private async releaseGroupCoupon(order: T): Promise<void> {
		if (!order.orderCoupon) return;
		const active = await this.orderModel
			.countDocuments({ orderGroupCode: order.orderGroupCode, orderStatus: { $ne: OrderStatus.CANCELLED } })
			.exec();
		if (!active) await this.couponService.releaseCoupon(order.orderCoupon);
	}

	private async giveBackStock(item: T): Promise<void> {
		const inc: T = { productStock: item.itemQuantity, productSold: -item.itemQuantity };
		const arrayFilters: T[] = [];
		(item.itemOptions ?? []).forEach((option: T, index: number) => {
			inc[`productOptions.$[o${index}].optionStock`] = item.itemQuantity;
			arrayFilters.push({
				[`o${index}.optionGroup`]: option.optionGroup,
				[`o${index}.optionValue`]: option.optionValue,
			});
		});
		await this.productModel
			.updateOne({ _id: item.productId }, { $inc: inc }, arrayFilters.length ? { arrayFilters } : {})
			.exec();
	}

	getHello(): string {
		return 'Welcome clicon-batch server!';
	}
}
