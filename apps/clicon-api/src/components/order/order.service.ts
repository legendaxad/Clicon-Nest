import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId, PipelineStage } from 'mongoose';
import moment from 'moment';
import { CartLine, CartSummary, Order, OrderGroup, OrderStats, OrderItem, Orders } from '../../libs/dto/order/order';
import {
	CartInput,
	OrderInput,
	OrderItemInput,
	OrdersInquiry,
	TrackOrderInput,
} from '../../libs/dto/order/order.input';
import { OrderUpdate, OrderUpdateByAdmin } from '../../libs/dto/order/order.update';
import { Product } from '../../libs/dto/product/product';
import { Member } from '../../libs/dto/member/member';
import { Message, Direction } from '../../libs/enums/common.enum';
import { OrderStatus, PaymentMethod, PaymentStatus } from '../../libs/enums/order.enum';
import { ProductStatus } from '../../libs/enums/product.enum';
import { MemberStatus, MemberType } from '../../libs/enums/member.enum';
import {
	DECLINED_TEST_CARD,
	DELIVERY_DAYS,
	escapeRegex,
	isCardExpired,
	isValidCardNumber,
	lookupMember,
	lookupSeller,
	makeOrderCode,
	roundMoney,
	SHIPPING_FEE,
	SHIPPING_FREE_FROM,
	shapeIntoMongoObjectId,
} from '../../libs/config';
import { T } from '../../libs/types/common';
import { CouponCheck, CouponService } from '../coupon/coupon.service';
import { LiveService } from '../live/live.service';
import { MemberService } from '../member/member.service';

/** the next step a seller may take from each status **/
const nextStatus: { [key in OrderStatus]?: OrderStatus } = {
	[OrderStatus.PLACED]: OrderStatus.PACKAGING,
	[OrderStatus.PACKAGING]: OrderStatus.ON_THE_ROAD,
	[OrderStatus.ON_THE_ROAD]: OrderStatus.DELIVERED,
};
const cancellable = [OrderStatus.PLACED, OrderStatus.PACKAGING];

const activityText = (status: OrderStatus, storeName?: string): string => {
	switch (status) {
		case OrderStatus.PLACED:
			return 'Your order has been confirmed.';
		case OrderStatus.PACKAGING:
			return `Your order is successfully verified and ${storeName ?? 'the seller'} is packing it.`;
		case OrderStatus.ON_THE_ROAD:
			return 'Your order is on the road. Our delivery man has picked it up.';
		case OrderStatus.DELIVERED:
			return 'Your order has been delivered. Thank you for shopping at Clicon!';
		case OrderStatus.CANCELLED:
			return 'Your order was cancelled.';
	}
};

interface PreparedLine extends CartLine {
	itemSku?: string;
}

@Injectable()
export class OrderService {
	constructor(
		@InjectModel('Order') private readonly orderModel: Model<Order>,
		@InjectModel('Product') private readonly productModel: Model<Product>,
		@InjectModel('Member') private readonly memberModel: Model<Member>,
		private couponService: CouponService,
		private liveService: LiveService,
		private memberService: MemberService,
	) {}

	/** CART: prices, stock and coupon always come from the database, never from the browser **/

	public async getCartSummary(memberId: ObjectId | null, input: CartInput): Promise<CartSummary> {
		const { summary } = await this.buildCart(memberId, input);
		return summary;
	}

	private async buildCart(
		memberId: ObjectId | null,
		input: CartInput,
	): Promise<{ summary: CartSummary; lines: PreparedLine[]; couponCheck?: CouponCheck }> {
		const ids = [...new Set(input.items.map((ele) => ele.productId))].map((id) => shapeIntoMongoObjectId(id));
		const products: T[] = await this.productModel
			.aggregate([{ $match: { _id: { $in: ids } } }, lookupMember, { $unwind: '$memberData' }])
			.exec();

		const lines: PreparedLine[] = input.items.map((item) => this.prepareLine(memberId, item, products));
		const subtotal = roundMoney(
			lines.filter((ele) => ele.available).reduce((sum, ele) => sum + ele.itemPrice * ele.itemQuantity, 0),
		);

		let discount = 0,
			couponCheck: CouponCheck | undefined;
		if (input.couponCode) {
			couponCheck = await this.couponService.checkCoupon(input.couponCode, subtotal);
			discount = couponCheck.discount;
		}

		const afterDiscount = roundMoney(subtotal - discount);
		const shipping = subtotal === 0 || afterDiscount >= SHIPPING_FREE_FROM ? 0 : SHIPPING_FEE;
		const sellers = new Set(lines.filter((ele) => ele.available).map((ele) => String(ele.sellerId)));

		const summary: CartSummary = {
			lines: lines,
			subtotal: subtotal,
			discount: discount,
			shipping: shipping,
			total: roundMoney(afterDiscount + shipping),
			sellerCount: sellers.size,
			couponCode: couponCheck?.coupon?.couponCode ?? (input.couponCode ? input.couponCode.toUpperCase() : undefined),
			couponProblem: couponCheck?.problem,
		};
		return { summary, lines, couponCheck };
	}

	private prepareLine(memberId: ObjectId | null, item: OrderItemInput, products: T[]): PreparedLine {
		const product = products.find((ele) => String(ele._id) === item.productId);
		const picks = item.itemOptions ?? [];
		const line: PreparedLine = {
			productId: product?._id ?? item.productId,
			itemTitle: product?.productTitle ?? 'Unknown product',
			itemImage: product?.productImages?.[0],
			itemSku: product?.productSku,
			itemPrice: 0,
			itemRegularPrice: 0,
			itemQuantity: item.itemQuantity,
			itemStock: 0,
			itemOptions: picks.map((ele) => ({ optionGroup: ele.optionGroup, optionValue: ele.optionValue })),
			sellerId: product?.memberId,
			sellerName: product?.memberData?.memberStoreName,
			available: false,
		};

		if (!product || product.productStatus !== ProductStatus.ACTIVE) {
			line.problem = 'This product is no longer available.';
			return line;
		}
		if (product.memberData?.memberStatus !== MemberStatus.ACTIVE) {
			line.problem = 'This store is not selling right now.';
			return line;
		}
		if (memberId && String(product.memberId) === String(memberId)) {
			line.problem = 'You can not buy your own product.';
			return line;
		}

		// every option group of the product needs exactly one pick
		const groups: string[] = [...new Set<string>(product.productOptions.map((ele: T) => ele.optionGroup))];
		const chosen: T[] = [];
		for (const group of groups) {
			const pick = picks.find((ele) => ele.optionGroup === group);
			const option =
				pick &&
				product.productOptions.find((ele: T) => ele.optionGroup === group && ele.optionValue === pick.optionValue);
			if (!option) {
				line.problem = `Please choose a ${group.toLowerCase()}.`;
				return line;
			}
			chosen.push(option);
		}
		line.itemOptions = chosen.map((ele) => ({ optionGroup: ele.optionGroup, optionValue: ele.optionValue }));

		const delta = chosen.reduce((sum, ele) => sum + (ele.optionPriceDelta ?? 0), 0);
		const stock = chosen.reduce((min, ele) => Math.min(min, ele.optionStock ?? 0), product.productStock);
		line.itemRegularPrice = roundMoney(product.productPrice + delta);
		line.itemPrice = roundMoney((product.productSalePrice ?? product.productPrice) + delta);
		line.itemStock = stock;

		if (stock < 1) line.problem = 'Sold out.';
		else if (item.itemQuantity > stock) line.problem = `Only ${stock} left in stock.`;
		else line.available = true;

		return line;
	}

	/** CHECKOUT **/

	public async createOrder(input: OrderInput): Promise<OrderGroup> {
		const { memberId } = input;
		const { summary, lines, couponCheck } = await this.buildCart(memberId, input);

		if (lines.some((ele) => !ele.available)) throw new BadRequestException(Message.CART_PROBLEM);
		if (couponCheck?.problem) throw new BadRequestException(couponCheck.problem);

		const paymentCard = await this.checkPayment(input);

		// 1. take the stock, one product at a time, and give it back if any of them fails
		const taken: PreparedLine[] = [];
		for (const line of lines) {
			const ok = await this.takeStock(line);
			if (!ok) {
				for (const done of taken) await this.giveBackStock(done);
				throw new BadRequestException(Message.OUT_OF_STOCK);
			}
			taken.push(line);
		}

		// 2. coupon use, also atomic
		if (couponCheck?.coupon) {
			const used = await this.couponService.useCoupon(couponCheck.coupon._id);
			if (!used) {
				for (const done of taken) await this.giveBackStock(done);
				throw new BadRequestException(Message.COUPON_USED_UP);
			}
		}

		// 3. one order per seller, the discount is shared by order value and shipping goes on the first order
		const groupCode = await this.makeUniqueGroupCode();
		const sellerIds = [...new Set(lines.map((ele) => String(ele.sellerId)))];
		const paid = input.paymentMethod !== PaymentMethod.CASH;
		const now = new Date();
		let discountLeft = summary.discount;

		const docs = sellerIds.map((sellerId, index) => {
			const sellerLines = lines.filter((ele) => String(ele.sellerId) === sellerId);
			const subtotal = roundMoney(sellerLines.reduce((sum, ele) => sum + ele.itemPrice * ele.itemQuantity, 0));
			const isLast = index === sellerIds.length - 1;
			const discount = isLast
				? roundMoney(discountLeft)
				: roundMoney(summary.subtotal ? (summary.discount * subtotal) / summary.subtotal : 0);
			discountLeft = roundMoney(discountLeft - discount);
			const shipping = index === 0 ? summary.shipping : 0;

			const items: OrderItem[] = sellerLines.map((ele) => ({
				productId: ele.productId,
				itemTitle: ele.itemTitle,
				itemImage: ele.itemImage,
				itemSku: ele.itemSku,
				itemPrice: ele.itemPrice,
				itemQuantity: ele.itemQuantity,
				itemOptions: ele.itemOptions,
			}));
			const activities = [
				{ activityStatus: OrderStatus.PLACED, activityText: activityText(OrderStatus.PLACED), createdAt: now },
			];

			return {
				orderCode: sellerIds.length > 1 ? `${groupCode}-${index + 1}` : groupCode,
				orderGroupCode: groupCode,
				orderStatus: OrderStatus.PLACED,
				paymentMethod: input.paymentMethod,
				paymentStatus: paid ? PaymentStatus.PAID : PaymentStatus.UNPAID,
				orderPaymentCard: paymentCard,
				orderItems: items,
				orderSubtotal: subtotal,
				orderDiscount: discount,
				orderShipping: shipping,
				orderTotal: roundMoney(subtotal - discount + shipping),
				orderCoupon: couponCheck?.coupon?.couponCode,
				orderAddress: input.orderAddress,
				orderNote: input.orderNote,
				orderActivities: activities,
				expectedAt: moment().add(DELIVERY_DAYS, 'days').toDate(),
				memberId: memberId,
				sellerId: shapeIntoMongoObjectId(sellerId),
			};
		});

		let orders: Order[];
		try {
			orders = (await this.orderModel.insertMany(docs)).map((ele) => ele.toObject() as Order);
		} catch (err) {
			console.log('Error, Service.createOrder:', err.message);
			for (const done of taken) await this.giveBackStock(done);
			if (couponCheck?.coupon) await this.couponService.releaseCoupon(couponCheck.coupon.couponCode);
			throw new BadRequestException(Message.CREATE_FAILED);
		}

		// 4. counters and live events
		await this.memberService.memberStatsEditor({ _id: memberId, targetKey: 'memberOrders', modifier: 1 });
		for (const order of orders) {
			await this.memberService.memberStatsEditor({ _id: order.sellerId, targetKey: 'memberSales', modifier: 1 });
			await this.liveService.publishSellerOrder(order);
		}
		await this.publishStocks(lines.map((ele) => ele.productId));
		await this.liveService.publishActivity({
			productId: lines[0].productId,
			productTitle: lines[0].itemTitle,
			productImage: lines[0].itemImage,
			buyerName: `${input.orderAddress.firstName} ${input.orderAddress.lastName.charAt(0).toUpperCase()}.`,
			buyerCity: input.orderAddress.city,
			createdAt: now,
		});

		return await this.getOrderGroup(memberId, groupCode);
	}

	/** simulated payment: card numbers are checked like a real form, 4000 0000 0000 0002 is always declined **/
	private async checkPayment(input: OrderInput): Promise<string | undefined> {
		if (input.paymentMethod !== PaymentMethod.CARD) return undefined;

		// a saved card (screen 31) only keeps its last 4 digits, so the simulated payment trusts it
		if (input.savedCardId) {
			const member: Member = await this.memberModel.findById(input.memberId).select('memberCards').lean().exec();
			const card = member?.memberCards?.find((ele) => String(ele._id) === String(input.savedCardId));
			if (!card) throw new BadRequestException(Message.CARD_REQUIRED);
			if (isCardExpired(card.cardExpiry)) throw new BadRequestException(Message.CARD_EXPIRED);
			return `•••• ${card.cardLast4}`;
		}

		if (!input.card) throw new BadRequestException(Message.CARD_REQUIRED);

		const number = input.card.cardNumber.replace(/\s/g, '');
		if (!isValidCardNumber(number)) throw new BadRequestException(Message.CARD_INVALID);
		const [month, year] = input.card.cardExpiry.split('/').map((ele) => Number(ele));
		const expiry = moment({ year: 2000 + year, month: month - 1 }).endOf('month');
		if (expiry.isBefore(moment())) throw new BadRequestException(Message.CARD_EXPIRED);
		if (number === DECLINED_TEST_CARD) throw new BadRequestException(Message.PAYMENT_DECLINED);

		return `•••• ${number.slice(-4)}`;
	}

	private stockQuery(line: { productId: ObjectId; itemQuantity: number; itemOptions: T[] }, take: boolean) {
		const quantity = line.itemQuantity;
		const filter: T = { _id: line.productId };
		const inc: T = { productStock: take ? -quantity : quantity, productSold: take ? quantity : -quantity };
		const arrayFilters: T[] = [];

		if (take) {
			filter.productStatus = ProductStatus.ACTIVE;
			filter.productStock = { $gte: quantity };
		}
		const elemMatches: T[] = [];
		line.itemOptions.forEach((option, index) => {
			const match: T = { optionGroup: option.optionGroup, optionValue: option.optionValue };
			if (take) match.optionStock = { $gte: quantity };
			elemMatches.push({ productOptions: { $elemMatch: match } });
			inc[`productOptions.$[o${index}].optionStock`] = take ? -quantity : quantity;
			arrayFilters.push({
				[`o${index}.optionGroup`]: option.optionGroup,
				[`o${index}.optionValue`]: option.optionValue,
			});
		});
		if (elemMatches.length) filter.$and = elemMatches;

		return { filter, update: { $inc: inc }, options: arrayFilters.length ? { arrayFilters } : {} };
	}

	private async takeStock(line: PreparedLine): Promise<boolean> {
		const { filter, update, options } = this.stockQuery(line, true);
		const result = await this.productModel.updateOne(filter, update, options).exec();
		return result.modifiedCount === 1;
	}

	private async giveBackStock(line: { productId: ObjectId; itemQuantity: number; itemOptions: T[] }): Promise<void> {
		const { filter, update, options } = this.stockQuery(line, false);
		await this.productModel.updateOne(filter, update, options).exec();
	}

	private async publishStocks(productIds: ObjectId[]): Promise<void> {
		const ids = [...new Set(productIds.map((ele) => String(ele)))].map((id) => shapeIntoMongoObjectId(id));
		const products = await this.productModel
			.find({ _id: { $in: ids } }, { productStock: 1, productSold: 1, productOptions: 1 })
			.lean()
			.exec();
		for (const product of products) await this.liveService.publishStock(product as T as Product);
	}

	private async makeUniqueGroupCode(): Promise<string> {
		for (let i = 0; i < 5; i++) {
			const code = makeOrderCode();
			const exist = await this.orderModel.exists({ orderGroupCode: code });
			if (!exist) return code;
		}
		throw new InternalServerErrorException(Message.SOMETHING_WENT_WRONG);
	}

	private toGroup(orders: Order[]): OrderGroup {
		return {
			orderGroupCode: orders[0].orderGroupCode,
			groupTotal: roundMoney(orders.reduce((sum, ele) => sum + ele.orderTotal, 0)),
			orders: orders,
			createdAt: orders[0].createdAt,
		};
	}

	/** BUYER **/

	public async getOrderGroup(memberId: ObjectId, orderGroupCode: string): Promise<OrderGroup> {
		const orders = await this.orderModel
			.aggregate([
				{ $match: { memberId: memberId, orderGroupCode: orderGroupCode } },
				{ $sort: { orderCode: 1 } },
				lookupSeller,
				{ $unwind: '$sellerData' },
			])
			.exec();
		if (!orders.length) throw new InternalServerErrorException(Message.NO_DATA_FOUND);
		return this.toGroup(orders);
	}

	public async trackOrder(input: TrackOrderInput): Promise<OrderGroup> {
		const code = input.orderCode.replace('#', '').trim();
		const groupCode = code.split('-')[0];
		const orders = await this.orderModel
			.aggregate([
				{ $match: { orderGroupCode: groupCode, 'orderAddress.email': input.email.trim().toLowerCase() } },
				{ $sort: { orderCode: 1 } },
				lookupSeller,
				{ $unwind: '$sellerData' },
			])
			.exec();
		if (!orders.length) throw new BadRequestException(Message.ORDER_NOT_FOUND);
		return this.toGroup(orders);
	}

	public async getMyOrders(memberId: ObjectId, input: OrdersInquiry): Promise<Orders> {
		const match: T = { memberId: memberId };
		return await this.getOrderList(match, input);
	}

	public async getMyOrderStats(memberId: ObjectId): Promise<OrderStats> {
		const result: T[] = await this.orderModel
			.aggregate([{ $match: { memberId: memberId } }, { $group: { _id: '$orderStatus', count: { $sum: 1 } } }])
			.exec();
		const count = (statuses: OrderStatus[]) =>
			result.filter((ele) => statuses.includes(ele._id)).reduce((sum, ele) => sum + ele.count, 0);

		return {
			totalOrders: count(Object.values(OrderStatus)),
			pendingOrders: count([OrderStatus.PLACED, OrderStatus.PACKAGING, OrderStatus.ON_THE_ROAD]),
			completedOrders: count([OrderStatus.DELIVERED]),
			cancelledOrders: count([OrderStatus.CANCELLED]),
		};
	}

	public async getOrder(member: T, orderId: ObjectId): Promise<Order> {
		const result = await this.orderModel
			.aggregate([
				{ $match: { _id: orderId } },
				lookupSeller,
				{ $unwind: '$sellerData' },
				lookupMember,
				{ $unwind: '$memberData' },
			])
			.exec();
		const order: Order = result[0];
		if (!order) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		const memberId = String(member._id);
		const allowed =
			member.memberType === MemberType.ADMIN ||
			String(order.memberId) === memberId ||
			String(order.sellerId) === memberId;
		if (!allowed) throw new InternalServerErrorException(Message.NO_DATA_FOUND);
		return order;
	}

	/** a buyer can cancel while the seller has not shipped yet **/
	public async cancelOrder(memberId: ObjectId, orderId: ObjectId): Promise<Order> {
		const order = await this.orderModel.findOne({ _id: orderId, memberId: memberId }).lean().exec();
		if (!order) throw new InternalServerErrorException(Message.NO_DATA_FOUND);
		if (order.orderStatus !== OrderStatus.PLACED) throw new BadRequestException(Message.WRONG_ORDER_STATUS);

		return await this.changeStatus(order, OrderStatus.CANCELLED, 'You cancelled this order.');
	}

	/** SELLER **/

	public async getSellerOrders(sellerId: ObjectId, input: OrdersInquiry): Promise<Orders> {
		const match: T = { sellerId: sellerId };
		return await this.getOrderList(match, input, true);
	}

	public async updateOrderBySeller(sellerId: ObjectId, input: OrderUpdate): Promise<Order> {
		const order = await this.orderModel.findOne({ _id: input._id, sellerId: sellerId }).lean().exec();
		if (!order) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		const isNext = nextStatus[order.orderStatus] === input.orderStatus;
		const isCancel = input.orderStatus === OrderStatus.CANCELLED && cancellable.includes(order.orderStatus);
		if (!isNext && !isCancel) throw new BadRequestException(Message.WRONG_ORDER_STATUS);

		return await this.changeStatus(order, input.orderStatus, input.activityText);
	}

	/** ADMIN **/

	public async getAllOrdersByAdmin(input: OrdersInquiry): Promise<Orders> {
		return await this.getOrderList({}, input, true);
	}

	public async updateOrderByAdmin(input: OrderUpdateByAdmin): Promise<Order> {
		const order = await this.orderModel.findById(input._id).lean().exec();
		if (!order) throw new InternalServerErrorException(Message.NO_DATA_FOUND);
		if (order.orderStatus === OrderStatus.CANCELLED && input.orderStatus && input.orderStatus !== OrderStatus.CANCELLED)
			throw new BadRequestException(Message.WRONG_ORDER_STATUS);

		if (input.paymentStatus)
			await this.orderModel.updateOne({ _id: order._id }, { paymentStatus: input.paymentStatus });
		if (input.orderStatus && input.orderStatus !== order.orderStatus)
			return await this.changeStatus(
				{ ...order, paymentStatus: input.paymentStatus ?? order.paymentStatus },
				input.orderStatus,
				input.activityText,
			);

		return await this.getOrderById(order._id);
	}

	/** shared **/

	private async changeStatus(order: T, orderStatus: OrderStatus, text?: string): Promise<Order> {
		const seller = await this.memberModel.findById(order.sellerId).lean().exec();
		const set: T = { orderStatus: orderStatus };
		if (orderStatus === OrderStatus.DELIVERED) {
			set.deliveredAt = new Date();
			if (order.paymentMethod === PaymentMethod.CASH) set.paymentStatus = PaymentStatus.PAID;
		}
		if (orderStatus === OrderStatus.CANCELLED) {
			set.cancelledAt = new Date();
			if (order.paymentStatus === PaymentStatus.PAID) set.paymentStatus = PaymentStatus.REFUNDED;
		}
		const activity = {
			activityStatus: orderStatus,
			activityText: text ?? activityText(orderStatus, seller?.memberStoreName),
			createdAt: new Date(),
		};

		// the status in the filter stops two clicks from moving the order twice
		const result = await this.orderModel
			.findOneAndUpdate(
				{ _id: order._id, orderStatus: order.orderStatus },
				{ $set: set, $push: { orderActivities: activity } },
				{ returnDocument: 'after' },
			)
			.lean()
			.exec();
		if (!result) throw new BadRequestException(Message.WRONG_ORDER_STATUS);

		if (orderStatus === OrderStatus.CANCELLED) {
			for (const item of order.orderItems) await this.giveBackStock(item);
			await this.publishStocks(order.orderItems.map((ele: T) => ele.productId));
		}

		const updated = await this.getOrderById(result._id);
		await this.liveService.publishOrderStatus(updated);
		return updated;
	}

	private async getOrderById(orderId: ObjectId): Promise<Order> {
		const result = await this.orderModel
			.aggregate([{ $match: { _id: orderId } }, lookupSeller, { $unwind: '$sellerData' }])
			.exec();
		return result[0];
	}

	private async getOrderList(match: T, input: OrdersInquiry, withBuyer: boolean = false): Promise<Orders> {
		const { orderStatus, text } = input.search;
		if (orderStatus) match.orderStatus = orderStatus;
		if (text) {
			const regex = new RegExp(escapeRegex(text.replace('#', '')), 'i');
			match.$or = [
				{ orderCode: regex },
				{ 'orderAddress.firstName': regex },
				{ 'orderAddress.lastName': regex },
				{ 'orderItems.itemTitle': regex },
			];
		}
		const sort: T = { [input?.sort ?? 'createdAt']: input?.direction ?? Direction.DESC, _id: -1 };

		const listStages: PipelineStage.FacetPipelineStage[] = [
			{ $skip: (input.page - 1) * input.limit },
			{ $limit: input.limit },
			lookupSeller,
			{ $unwind: '$sellerData' },
		];
		if (withBuyer) listStages.push(lookupMember, { $unwind: '$memberData' });

		const result = await this.orderModel
			.aggregate([
				{ $match: match },
				{ $sort: sort },
				{ $facet: { list: listStages, metaCounter: [{ $count: 'total' }] } },
			])
			.exec();
		if (!result.length) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		return result[0];
	}
}
