import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId, PipelineStage } from 'mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import moment from 'moment';
import {
	CartLine,
	CartSummary,
	Order,
	OrderGroup,
	OrderItem,
	Orders,
	OrderStats,
	ShippingOption,
} from '../../libs/dto/order/order';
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
import {
	hiddenPaymentStatuses,
	OrderStatus,
	PaymentMethod,
	PaymentStatus,
	ShippingMethod,
} from '../../libs/enums/order.enum';
import { NotificationType } from '../../libs/enums/notification.enum';
import { ProductStatus } from '../../libs/enums/product.enum';
import { MemberStatus, MemberType } from '../../libs/enums/member.enum';
import {
	escapeRegex,
	lookupMember,
	lookupSeller,
	makeOrderCode,
	PAYMENT_CURRENCY,
	PAYMENT_SESSION_MINUTES,
	roundMoney,
	shapeIntoMongoObjectId,
	shippingMethods,
} from '../../libs/config';
import { T } from '../../libs/types/common';
import { CouponCheck, CouponService } from '../coupon/coupon.service';
import { LiveService } from '../live/live.service';
import { MemberService } from '../member/member.service';
import { PaymentService, PaymentSession } from '../payment/payment.service';
import { PointService } from '../point/point.service';
import { AlertService } from '../alert/alert.service';
import { NotificationService } from '../notification/notification.service';

/** the next step a seller may take from each status **/
const nextStatus: { [key in OrderStatus]?: OrderStatus } = {
	[OrderStatus.PLACED]: OrderStatus.PACKAGING,
	[OrderStatus.PACKAGING]: OrderStatus.ON_THE_ROAD,
	[OrderStatus.ON_THE_ROAD]: OrderStatus.DELIVERED,
};
const cancellable = [OrderStatus.PLACED, OrderStatus.PACKAGING];
const WAITING_TEXT = 'We are waiting for your payment.';
const PAID_TEXT = 'We received your payment and your order is confirmed.';
const NOT_PAID_TEXT = 'The payment was not finished, so this order was closed. Nothing was charged.';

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
		private paymentService: PaymentService,
		private pointService: PointService,
		private alertService: AlertService,
		private notificationService: NotificationService,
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
		const shippingMethod = input.shippingMethod ?? ShippingMethod.STANDARD;
		const shippingOptions = this.getShippingOptions(afterDiscount);
		const shipping = subtotal ? shippingOptions.find((ele) => ele.shippingMethod === shippingMethod).shippingFee : 0;

		const balance = memberId ? await this.pointService.getBalance(memberId) : 0;
		const pointUse = this.pointService.getPointUse(balance, afterDiscount);
		const pointsDiscount = input.usePoints ? pointUse.discount : 0;
		const sellers = new Set(lines.filter((ele) => ele.available).map((ele) => String(ele.sellerId)));

		const summary: CartSummary = {
			lines: lines,
			subtotal: subtotal,
			discount: discount,
			shipping: shipping,
			shippingMethod: shippingMethod,
			shippingOptions: shippingOptions,
			pointsUsable: pointUse.points,
			pointsUsed: input.usePoints ? pointUse.points : 0,
			pointsDiscount: pointsDiscount,
			total: roundMoney(afterDiscount - pointsDiscount + shipping),
			sellerCount: sellers.size,
			couponCode: couponCheck?.coupon?.couponCode ?? (input.couponCode ? input.couponCode.toUpperCase() : undefined),
			couponProblem: couponCheck?.problem,
		};
		return { summary, lines, couponCheck };
	}

	/** amount = products after the coupon **/
	private getShippingOptions(amount: number): ShippingOption[] {
		return shippingMethods.map((ele) => ({
			...ele,
			shippingFee: ele.shippingFreeFrom !== null && amount >= ele.shippingFreeFrom ? 0 : ele.shippingFee,
			expectedAt: moment().add(ele.shippingDays, 'days').toDate(),
		}));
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
		this.paymentService.checkMethod(input.paymentMethod);
		const { summary, lines, couponCheck } = await this.buildCart(memberId, input);

		if (lines.some((ele) => !ele.available)) throw new BadRequestException(Message.CART_PROBLEM);
		if (couponCheck?.problem) throw new BadRequestException(couponCheck.problem);

		const byCard = input.paymentMethod === PaymentMethod.CARD;
		const customerId = byCard ? await this.openPaymentCustomer(memberId) : undefined;

		// 1. take the stock, the coupon and the points one by one; if a step fails, everything taken before goes back
		const undo: (() => Promise<unknown>)[] = [];
		const stop = async (message: string): Promise<never> => {
			for (const step of undo.reverse()) await step();
			throw new BadRequestException(message);
		};
		for (const line of lines) {
			if (!(await this.takeStock(line))) return await stop(Message.OUT_OF_STOCK);
			undo.push(() => this.giveBackStock(line));
		}
		if (couponCheck?.coupon) {
			const { _id, couponCode } = couponCheck.coupon;
			if (!(await this.couponService.useCoupon(_id))) return await stop(Message.COUPON_USED_UP);
			undo.push(() => this.couponService.releaseCoupon(couponCode));
		}
		if (summary.pointsUsed) {
			const taken = await this.pointService.takePoints(memberId, summary.pointsUsed);
			if (!taken) return await stop(Message.NOT_ENOUGH_POINTS);
			undo.push(() => this.pointService.giveBackPoints(memberId, summary.pointsUsed));
		}

		// 2. one order per seller; a card order waits as PENDING until the provider confirms the payment
		const groupCode = await this.makeUniqueGroupCode();
		const docs = this.makeOrderDocs(input, summary, lines, groupCode, couponCheck?.coupon?.couponCode);
		let orders: Order[];
		try {
			orders = (await this.orderModel.insertMany(docs)).map((ele) => ele.toObject() as Order);
		} catch (err) {
			console.log('Error, Service.createOrder:', err instanceof Error ? err.message : err);
			return await stop(Message.CREATE_FAILED);
		}
		for (const order of orders) await this.pointService.recordUsed(order);
		await this.publishStocks(lines.map((ele) => ele.productId));

		if (!byCard) {
			for (const order of orders) await this.announceOrder(order);
			return await this.getOrderGroup(memberId, groupCode);
		}

		// 3. the buyer pays on the provider's page; without that page the order is closed again
		try {
			const session = await this.paymentService.createSession({
				orderGroupCode: groupCode,
				amount: summary.total,
				itemTitles: lines.map((ele) => `${ele.itemQuantity} x ${ele.itemTitle}`),
				email: input.orderAddress.email,
				customerId: customerId,
			});
			await this.orderModel.updateMany({ orderGroupCode: groupCode }, { paymentSessionId: session.sessionId }).exec();
			const group = await this.getOrderGroup(memberId, groupCode);
			return { ...group, paymentUrl: session.paymentUrl };
		} catch (err) {
			console.log('Error, Service.createOrder:', err instanceof Error ? err.message : err);
			await this.closeUnpaidGroup(groupCode);
			throw new BadRequestException(Message.PAYMENT_NOT_STARTED);
		}
	}

	private async openPaymentCustomer(memberId: ObjectId): Promise<string> {
		try {
			return await this.memberService.getPaymentCustomer(memberId);
		} catch (err) {
			console.log('Error, openPaymentCustomer:', err instanceof Error ? err.message : err);
			throw new BadRequestException(Message.PAYMENT_NOT_STARTED);
		}
	}

	/** the discount and the points are shared by order value, the shipping goes on the first order **/
	private makeOrderDocs(
		input: OrderInput,
		summary: CartSummary,
		lines: PreparedLine[],
		groupCode: string,
		couponCode?: string,
	): Partial<Order>[] {
		const sellerIds = [...new Set(lines.map((ele) => String(ele.sellerId)))];
		const byCard = input.paymentMethod === PaymentMethod.CARD;
		const expectedAt = summary.shippingOptions.find((ele) => ele.shippingMethod === summary.shippingMethod).expectedAt;
		let discountLeft = summary.discount,
			pointsLeft = summary.pointsUsed;

		return sellerIds.map((sellerId, index) => {
			const sellerLines = lines.filter((ele) => String(ele.sellerId) === sellerId);
			const subtotal = roundMoney(sellerLines.reduce((sum, ele) => sum + ele.itemPrice * ele.itemQuantity, 0));
			const share = summary.subtotal ? subtotal / summary.subtotal : 0;
			const isLast = index === sellerIds.length - 1;

			const discount = isLast ? roundMoney(discountLeft) : roundMoney(summary.discount * share);
			discountLeft = roundMoney(discountLeft - discount);
			const points = isLast ? pointsLeft : Math.floor(summary.pointsUsed * share);
			pointsLeft -= points;
			const pointsDiscount = this.pointService.getPointsValue(points);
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
			const activity = {
				activityStatus: OrderStatus.PLACED,
				activityText: byCard ? WAITING_TEXT : activityText(OrderStatus.PLACED),
				createdAt: new Date(),
			};

			return {
				orderCode: sellerIds.length > 1 ? `${groupCode}-${index + 1}` : groupCode,
				orderGroupCode: groupCode,
				orderStatus: OrderStatus.PLACED,
				paymentMethod: input.paymentMethod,
				paymentStatus: byCard ? PaymentStatus.PENDING : PaymentStatus.UNPAID,
				orderItems: items,
				orderSubtotal: subtotal,
				orderDiscount: discount,
				orderShipping: shipping,
				shippingMethod: summary.shippingMethod,
				orderPoints: points,
				orderPointsDiscount: pointsDiscount,
				orderTotal: roundMoney(subtotal - discount - pointsDiscount + shipping),
				orderCoupon: couponCode,
				orderAddress: input.orderAddress,
				orderNote: input.orderNote,
				orderActivities: [activity],
				expectedAt: expectedAt,
				memberId: input.memberId,
				sellerId: shapeIntoMongoObjectId(sellerId),
			};
		});
	}

	/** counters and live events of an order that really counts: cash on delivery, or a confirmed card payment **/
	private async announceOrder(order: Order): Promise<void> {
		await this.memberService.memberStatsEditor({ _id: order.sellerId, targetKey: 'memberSales', modifier: 1 });
		await this.liveService.publishSellerOrder(order);

		const isFirst = !order.orderCode.includes('-') || order.orderCode.endsWith('-1');
		if (!isFirst) return;
		await this.memberService.memberStatsEditor({ _id: order.memberId, targetKey: 'memberOrders', modifier: 1 });
		const { firstName, lastName, city } = order.orderAddress;
		await this.liveService.publishActivity({
			productId: order.orderItems[0].productId,
			productTitle: order.orderItems[0].itemTitle,
			productImage: order.orderItems[0].itemImage,
			buyerName: `${firstName} ${lastName.charAt(0).toUpperCase()}.`,
			buyerCity: city,
			createdAt: new Date(),
		});
	}

	/** CARD PAYMENT: the result always comes from the provider, never from the browser **/

	/** the buyer is back from the payment page, or wants to pay an open order now **/
	public async confirmPayment(memberId: ObjectId, orderGroupCode: string): Promise<OrderGroup> {
		const orders = await this.findGroup({ orderGroupCode: orderGroupCode, memberId: memberId });
		if (!orders.length) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		let paymentUrl: string | undefined;
		if (orders.some((ele) => ele.paymentStatus === PaymentStatus.PENDING) && orders[0].paymentSessionId) {
			const session = await this.settleGroup(orders);
			if (session.isOpen && !session.isPaid) paymentUrl = session.paymentUrl;
		}
		return { ...(await this.getOrderGroup(memberId, orderGroupCode)), paymentUrl };
	}

	/** from the webhook **/
	public async settlePaymentSession(sessionId: string): Promise<void> {
		const orders = await this.findGroup({ paymentSessionId: sessionId });
		if (orders.length) await this.settleGroup(orders);
	}

	/** safety net: buyers who closed the page, missed webhooks and refunds that did not go through **/
	@Cron(CronExpression.EVERY_10_MINUTES, { name: 'SETTLE_PAYMENTS' })
	public async settlePayments(): Promise<void> {
		if (!this.paymentService.isCardReady()) return;
		const limit = moment()
			.subtract(PAYMENT_SESSION_MINUTES + 4, 'minutes')
			.toDate();
		const waiting = await this.orderModel
			.distinct('orderGroupCode', { paymentStatus: PaymentStatus.PENDING, createdAt: { $lte: limit } })
			.exec();
		for (const orderGroupCode of waiting) {
			try {
				const orders = await this.findGroup({ orderGroupCode: orderGroupCode });
				if (orders[0]?.paymentSessionId) await this.settleGroup(orders);
				else await this.closeUnpaidGroup(orderGroupCode);
			} catch (err) {
				console.log('Error, settlePayments:', orderGroupCode, err instanceof Error ? err.message : err);
			}
		}

		const refunds: Order[] = await this.orderModel
			.find({ paymentStatus: PaymentStatus.REFUND_PENDING, paymentIntentId: { $exists: true } })
			.lean()
			.exec();
		for (const order of refunds) await this.refundOrder(order);
	}

	private async findGroup(match: T): Promise<Order[]> {
		return await this.orderModel.find(match).sort({ orderCode: 1 }).lean().exec();
	}

	private async settleGroup(orders: Order[]): Promise<PaymentSession> {
		const { orderGroupCode, paymentSessionId } = orders[0];
		const session = await this.paymentService.getSession(paymentSessionId);
		if (session.isPaid) await this.markGroupPaid(orders, session);
		else if (!session.isOpen) await this.closeUnpaidGroup(orderGroupCode);
		return session;
	}

	private async markGroupPaid(orders: Order[], session: PaymentSession): Promise<void> {
		const total = roundMoney(orders.reduce((sum, ele) => sum + ele.orderTotal, 0));
		if (total !== session.amount || session.currency !== PAYMENT_CURRENCY) {
			console.log(`Error, markGroupPaid: #${orders[0].orderGroupCode} costs ${total}, paid ${session.amount}`);
			throw new InternalServerErrorException(Message.SOMETHING_WENT_WRONG);
		}

		for (const order of orders) {
			// the status in the filter: the webhook and the returning buyer can both ask, only one of them counts
			const paid: Order = await this.orderModel
				.findOneAndUpdate(
					{ _id: order._id, paymentStatus: PaymentStatus.PENDING, orderStatus: OrderStatus.PLACED },
					{
						$set: {
							paymentStatus: PaymentStatus.PAID,
							paymentIntentId: session.paymentIntentId,
							orderPaymentCard: session.cardLast4 ? `•••• ${session.cardLast4}` : undefined,
							paidAt: new Date(),
						},
						$push: {
							orderActivities: { activityStatus: OrderStatus.PLACED, activityText: PAID_TEXT, createdAt: new Date() },
						},
					},
					{ returnDocument: 'after' },
				)
				.lean()
				.exec();
			if (paid) {
				await this.announceOrder(paid);
				continue;
			}

			// the payment arrived after the order was closed: the money goes straight back
			const late: Order = await this.orderModel
				.findOneAndUpdate(
					{ _id: order._id, paymentStatus: PaymentStatus.FAILED },
					{ $set: { paymentStatus: PaymentStatus.REFUND_PENDING, paymentIntentId: session.paymentIntentId } },
					{ returnDocument: 'after' },
				)
				.lean()
				.exec();
			if (late) await this.refundOrder(late);
		}
	}

	/** the card was never charged: stock, coupon and points go back **/
	private async closeUnpaidGroup(orderGroupCode: string): Promise<void> {
		const orders = await this.findGroup({
			orderGroupCode: orderGroupCode,
			orderStatus: OrderStatus.PLACED,
			paymentStatus: PaymentStatus.PENDING,
		});
		for (const order of orders) {
			// somebody else may close or pay it at the same moment
			await this.changeStatus(order, OrderStatus.CANCELLED, NOT_PAID_TEXT).catch(() => null);
		}
	}

	/** the order must already be REFUND_PENDING; a refund that fails is tried again by settlePayments **/
	private async refundOrder(order: T): Promise<boolean> {
		const ok = await this.paymentService.refund(order.paymentIntentId, order.orderTotal, String(order._id));
		if (ok) {
			await this.orderModel
				.updateOne(
					{ _id: order._id, paymentStatus: PaymentStatus.REFUND_PENDING },
					{ paymentStatus: PaymentStatus.REFUNDED },
				)
				.exec();
		}
		return ok;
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
			(String(order.sellerId) === memberId && !hiddenPaymentStatuses.includes(order.paymentStatus));
		if (!allowed) throw new InternalServerErrorException(Message.NO_DATA_FOUND);
		return order;
	}

	/** a buyer can cancel while the seller has not shipped yet **/
	public async cancelOrder(memberId: ObjectId, orderId: ObjectId): Promise<Order> {
		const order = await this.orderModel.findOne({ _id: orderId, memberId: memberId }).lean().exec();
		if (!order) throw new InternalServerErrorException(Message.NO_DATA_FOUND);
		if (order.orderStatus !== OrderStatus.PLACED) throw new BadRequestException(Message.WRONG_ORDER_STATUS);
		if (order.paymentStatus === PaymentStatus.PENDING) return await this.cancelWaitingOrder(order as Order);

		return await this.changeStatus(order, OrderStatus.CANCELLED, 'You cancelled this order.');
	}

	/** one card payment covers the whole checkout, so an unpaid group can only be closed together **/
	private async cancelWaitingOrder(order: Order): Promise<Order> {
		if (order.paymentSessionId && !(await this.paymentService.expireSession(order.paymentSessionId))) {
			await this.settlePaymentSession(order.paymentSessionId);
			throw new BadRequestException(Message.ALREADY_PAID);
		}
		await this.closeUnpaidGroup(order.orderGroupCode);
		return await this.getOrderById(order._id);
	}

	/** SELLER **/

	public async getSellerOrders(sellerId: ObjectId, input: OrdersInquiry): Promise<Orders> {
		const match: T = { sellerId: sellerId, paymentStatus: { $nin: hiddenPaymentStatuses } };
		return await this.getOrderList(match, input, true);
	}

	public async updateOrderBySeller(sellerId: ObjectId, input: OrderUpdate): Promise<Order> {
		const order = await this.orderModel
			.findOne({ _id: input._id, sellerId: sellerId, paymentStatus: { $nin: hiddenPaymentStatuses } })
			.lean()
			.exec();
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

		const isCancel = input.orderStatus === OrderStatus.CANCELLED;
		if (order.paymentStatus === PaymentStatus.PENDING) {
			if (!isCancel) throw new BadRequestException(Message.WRONG_ORDER_STATUS);
			return await this.cancelWaitingOrder(order as Order);
		}

		let paymentStatus: PaymentStatus = order.paymentStatus;
		if (input.paymentStatus && input.paymentStatus !== paymentStatus) {
			paymentStatus = await this.changePaymentStatus(order as Order, input.paymentStatus);
		}
		if (input.orderStatus && input.orderStatus !== order.orderStatus)
			return await this.changeStatus({ ...order, paymentStatus }, input.orderStatus, input.activityText);

		return await this.getOrderById(order._id);
	}

	/** an admin can note cash that changed hands and start a card refund, but never declare a card order paid **/
	private async changePaymentStatus(order: Order, paymentStatus: PaymentStatus): Promise<PaymentStatus> {
		const isRefund = paymentStatus === PaymentStatus.REFUNDED;
		const byProvider = order.paymentMethod === PaymentMethod.CARD && !!order.paymentIntentId;
		const allowed = [PaymentStatus.UNPAID, PaymentStatus.PAID, PaymentStatus.REFUNDED].includes(paymentStatus);
		if (!allowed || (order.paymentMethod === PaymentMethod.CARD && !isRefund)) {
			throw new BadRequestException(Message.NOT_ALLOWED_REQUEST);
		}

		const next = isRefund && byProvider ? PaymentStatus.REFUND_PENDING : paymentStatus;
		const result = await this.orderModel
			.updateOne({ _id: order._id, paymentStatus: order.paymentStatus }, { paymentStatus: next })
			.exec();
		if (!result.matchedCount) throw new BadRequestException(Message.WRONG_ORDER_STATUS);
		if (next === PaymentStatus.REFUND_PENDING && !(await this.refundOrder(order))) {
			throw new BadRequestException(Message.REFUND_FAILED);
		}
		return paymentStatus;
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
			if (order.paymentStatus === PaymentStatus.PENDING) set.paymentStatus = PaymentStatus.FAILED;
			// REFUNDED is only written once the money is really on its way
			if (order.paymentStatus === PaymentStatus.PAID) set.paymentStatus = PaymentStatus.REFUND_PENDING;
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
			const productIds = order.orderItems.map((ele: T) => ele.productId);
			await this.publishStocks(productIds);
			await this.alertService.checkProducts(productIds);
			await this.pointService.settleCancelled(result);
			await this.releaseGroupCoupon(result);
			if (set.paymentStatus === PaymentStatus.REFUND_PENDING && result.paymentIntentId) await this.refundOrder(result);
		}
		if (orderStatus === OrderStatus.DELIVERED && result.paymentStatus === PaymentStatus.PAID) {
			await this.pointService.earnPoints(result);
		}

		const updated = await this.getOrderById(result._id);
		if (updated.paymentStatus !== PaymentStatus.FAILED) {
			await this.liveService.publishOrderStatus(updated);
			await this.notificationService.createNotification({
				notificationType: NotificationType.ORDER_STATUS,
				notificationTitle: updated.orderCode,
				notificationImage: updated.orderItems[0]?.itemImage,
				orderStatus: orderStatus,
				orderId: updated._id,
				receiverId: updated.memberId,
			});
		}
		return updated;
	}

	/** the coupon was used once for the whole checkout, so it comes back with the last cancelled order **/
	private async releaseGroupCoupon(order: T): Promise<void> {
		if (!order.orderCoupon) return;
		const active = await this.orderModel
			.countDocuments({ orderGroupCode: order.orderGroupCode, orderStatus: { $ne: OrderStatus.CANCELLED } })
			.exec();
		if (!active) await this.couponService.releaseCoupon(order.orderCoupon);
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
