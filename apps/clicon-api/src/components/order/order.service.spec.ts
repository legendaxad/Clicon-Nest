import { ObjectId } from 'bson';
import { OrderService } from './order.service';
import { OrderStatus, PaymentMethod, PaymentStatus, ShippingMethod } from '../../libs/enums/order.enum';
import { ProductStatus } from '../../libs/enums/product.enum';
import { MemberStatus } from '../../libs/enums/member.enum';
import { Message } from '../../libs/enums/common.enum';
import { mockQuery } from '../../libs/test/mockQuery';
import { PointService } from '../point/point.service';

describe('OrderService', () => {
	const buyerId: any = new ObjectId();
	const sellerA = new ObjectId();
	const sellerB = new ObjectId();
	let products: any[], productModel: any, orderModel: any, couponService: any, orderService: OrderService;
	let paymentService: any, pointService: any, liveService: any, saved: any[];

	const makeProduct = (memberId: ObjectId, productPrice: number, extra: any = {}) => ({
		_id: new ObjectId(),
		memberId,
		productTitle: 'Product',
		productStatus: ProductStatus.ACTIVE,
		productPrice,
		productStock: 10,
		productOptions: [],
		memberData: { memberStatus: MemberStatus.ACTIVE, memberStoreName: 'Store' },
		...extra,
	});
	const toItems = (list: any[], itemQuantity = 1) => list.map((ele) => ({ productId: String(ele._id), itemQuantity }));
	const checkout = (extra: any = {}): any => ({
		memberId: buyerId,
		items: toItems(products),
		paymentMethod: PaymentMethod.CASH,
		orderAddress: { firstName: 'Kevin', lastName: 'Kim', city: 'Seoul' },
		...extra,
	});

	beforeEach(() => {
		jest.spyOn(console, 'log').mockImplementation();
		products = [];
		productModel = {
			aggregate: jest.fn(() => mockQuery(products)),
			updateOne: jest.fn(() => mockQuery({ modifiedCount: 1 })),
			find: jest.fn(() => mockQuery([])),
		};
		saved = [];
		orderModel = {
			exists: jest.fn().mockResolvedValue(null),
			insertMany: jest.fn(async (docs) => {
				saved = docs;
				return docs.map((ele: any) => ({ toObject: () => ele }));
			}),
			aggregate: jest.fn(() => mockQuery(saved.length ? saved : [{ orderItems: [], orderTotal: 0 }])),
			findOne: jest.fn(),
			find: jest.fn(() => mockQuery(saved)),
			updateOne: jest.fn(() => mockQuery({ matchedCount: 1, modifiedCount: 1 })),
			updateMany: jest.fn(() => mockQuery({ modifiedCount: 1 })),
			countDocuments: jest.fn(() => mockQuery(0)),
			findOneAndUpdate: jest.fn(() => mockQuery({ _id: 'orderId' })),
		};
		couponService = { checkCoupon: jest.fn(), useCoupon: jest.fn(), releaseCoupon: jest.fn() };
		liveService = {
			publishSellerOrder: jest.fn(),
			publishActivity: jest.fn(),
			publishStock: jest.fn(),
			publishOrderStatus: jest.fn(),
		};
		paymentService = {
			checkMethod: jest.fn(),
			isCardReady: jest.fn(() => true),
			createSession: jest.fn().mockResolvedValue({ sessionId: 'cs_1', paymentUrl: 'https://pay.test/1' }),
			getSession: jest.fn(),
			expireSession: jest.fn().mockResolvedValue(true),
			refund: jest.fn().mockResolvedValue(true),
		};
		pointService = new PointService({} as any, {} as any);
		jest.spyOn(pointService, 'getBalance').mockResolvedValue(0);
		for (const key of ['takePoints', 'giveBackPoints', 'recordUsed', 'earnPoints', 'settleCancelled'])
			jest.spyOn(pointService, key).mockResolvedValue(true);
		orderService = new OrderService(
			orderModel,
			productModel,
			{ findById: jest.fn(() => mockQuery(null)) } as any,
			couponService,
			liveService as any,
			{ memberStatsEditor: jest.fn(), getPaymentCustomer: jest.fn().mockResolvedValue('cus_1') } as any,
			paymentService,
			pointService,
			{ checkProducts: jest.fn() } as any,
			{ createNotification: jest.fn() } as any,
		);
	});
	afterEach(() => jest.restoreAllMocks());

	describe('getCartSummary', () => {
		it('uses the sale price and adds shipping under $100', async () => {
			products = [makeProduct(sellerA, 50, { productSalePrice: 40 })];
			const summary = await orderService.getCartSummary(buyerId, { items: toItems(products, 2) } as any);

			expect(summary).toMatchObject({ subtotal: 80, shipping: 10, total: 90 });
		});

		it('ships for free from $100', async () => {
			products = [makeProduct(sellerA, 50)];
			const summary = await orderService.getCartSummary(buyerId, { items: toItems(products, 2) } as any);

			expect(summary).toMatchObject({ subtotal: 100, shipping: 0, total: 100 });
		});

		it('charges express shipping also above $100', async () => {
			products = [makeProduct(sellerA, 200)];
			const input = { items: toItems(products), shippingMethod: ShippingMethod.EXPRESS } as any;

			expect(await orderService.getCartSummary(buyerId, input)).toMatchObject({ shipping: 25, total: 225 });
		});

		it('lets points pay at most half of the products', async () => {
			products = [makeProduct(sellerA, 50)];
			pointService.getBalance.mockResolvedValue(100000);
			const input = { items: toItems(products), usePoints: true } as any;

			expect(await orderService.getCartSummary(buyerId, input)).toMatchObject({
				pointsUsed: 2500,
				pointsDiscount: 25,
				total: 35,
			});
		});

		it.each([
			['a store that is not approved', { memberData: { memberStatus: MemberStatus.PENDING } }],
			['a sold out product', { productStock: 0 }],
			['the own product of the buyer', { memberId: buyerId }],
		])('does not sell %s', async (_name, extra) => {
			products = [makeProduct(sellerA, 50, extra)];
			const summary = await orderService.getCartSummary(buyerId, { items: toItems(products) } as any);

			expect(summary.lines[0].available).toBe(false);
			expect(summary.total).toBe(0);
		});
	});

	describe('createOrder', () => {
		it('makes one order per seller and shares the coupon without losing a cent', async () => {
			products = [makeProduct(sellerA, 100), makeProduct(sellerB, 50), makeProduct(sellerA, 33.33)];
			couponService.checkCoupon.mockResolvedValue({ coupon: { _id: 'c', couponCode: 'SAVE' }, discount: 10 });
			couponService.useCoupon.mockResolvedValue(true);
			const group = await orderService.createOrder(checkout({ couponCode: 'SAVE' }));

			expect(group.orders).toHaveLength(2);
			expect(group.orders.map((ele) => ele.orderSubtotal)).toEqual([133.33, 50]);
			expect(group.orders[0].orderDiscount + group.orders[1].orderDiscount).toBeCloseTo(10, 2);
			expect(group.groupTotal).toBe(173.33);
		});

		it('gives the first product back when the second one sells out', async () => {
			products = [makeProduct(sellerA, 100), makeProduct(sellerA, 50)];
			productModel.updateOne
				.mockReturnValueOnce(mockQuery({ modifiedCount: 1 }))
				.mockReturnValueOnce(mockQuery({ modifiedCount: 0 }));

			await expect(orderService.createOrder(checkout())).rejects.toThrow(Message.OUT_OF_STOCK);
			expect(productModel.updateOne).toHaveBeenCalledTimes(3);
			expect(productModel.updateOne.mock.calls[2][0]._id).toBe(products[0]._id);
			expect(productModel.updateOne.mock.calls[2][1].$inc.productStock).toBe(1);
			expect(orderModel.insertMany).not.toHaveBeenCalled();
		});

		it('takes no stock when the payment method is not connected', async () => {
			products = [makeProduct(sellerA, 100)];
			paymentService.checkMethod.mockImplementation(() => {
				throw new Error(Message.PAYMENT_NOT_AVAILABLE);
			});

			await expect(orderService.createOrder(checkout({ paymentMethod: PaymentMethod.PAYPAL }))).rejects.toThrow(
				Message.PAYMENT_NOT_AVAILABLE,
			);
			expect(productModel.updateOne).not.toHaveBeenCalled();
		});

		it('shares the spent points between the sellers without losing one', async () => {
			products = [makeProduct(sellerA, 100), makeProduct(sellerB, 33)];
			pointService.getBalance.mockResolvedValue(1001);
			const { orders } = await orderService.createOrder(checkout({ usePoints: true }));

			expect(orders[0].orderPoints + orders[1].orderPoints).toBe(1001);
			expect(orders[0].orderTotal + orders[1].orderTotal).toBeCloseTo(133 - 10.01, 2);
		});
	});

	describe('card payment', () => {
		const card = () => checkout({ paymentMethod: PaymentMethod.CARD });
		const waiting = (orderTotal: number) => ({
			_id: new ObjectId(),
			orderCode: '10000001',
			orderGroupCode: '10000001',
			orderStatus: OrderStatus.PLACED,
			paymentMethod: PaymentMethod.CARD,
			paymentStatus: PaymentStatus.PENDING,
			paymentSessionId: 'cs_1',
			orderItems: [{ productId: new ObjectId(), itemQuantity: 1, itemOptions: [] }],
			orderAddress: { firstName: 'Kevin', lastName: 'Kim', city: 'Seoul' },
			orderTotal,
		});
		const session = (extra: any = {}) => ({
			sessionId: 'cs_1',
			isPaid: true,
			isOpen: false,
			amount: 100,
			currency: 'usd',
			paymentIntentId: 'pi_1',
			cardLast4: '4242',
			...extra,
		});

		it('keeps a card order PENDING and tells nobody until it is paid', async () => {
			products = [makeProduct(sellerA, 100)];
			const group = await orderService.createOrder(card());

			expect(group.paymentUrl).toBe('https://pay.test/1');
			expect(group.orders[0].paymentStatus).toBe(PaymentStatus.PENDING);
			expect(paymentService.createSession.mock.calls[0][0].amount).toBe(100);
			expect(liveService.publishSellerOrder).not.toHaveBeenCalled();
		});

		it('closes the order again when the payment page can not be opened', async () => {
			products = [makeProduct(sellerA, 100)];
			paymentService.createSession.mockRejectedValue(new Error('down'));

			await expect(orderService.createOrder(card())).rejects.toThrow(Message.PAYMENT_NOT_STARTED);
			expect(orderModel.findOneAndUpdate.mock.calls[0][1].$set).toMatchObject({
				orderStatus: OrderStatus.CANCELLED,
				paymentStatus: PaymentStatus.FAILED,
			});
		});

		it('marks the order PAID only after the provider says so', async () => {
			saved = [waiting(100)];
			paymentService.getSession.mockResolvedValue(session());
			orderModel.findOneAndUpdate.mockReturnValue(mockQuery(saved[0]));
			await orderService.settlePaymentSession('cs_1');

			expect(orderModel.findOneAndUpdate.mock.calls[0][0].paymentStatus).toBe(PaymentStatus.PENDING);
			expect(orderModel.findOneAndUpdate.mock.calls[0][1].$set).toMatchObject({
				paymentStatus: PaymentStatus.PAID,
				paymentIntentId: 'pi_1',
			});
			expect(liveService.publishSellerOrder).toHaveBeenCalledTimes(1);
		});

		it.each([
			['another amount', { amount: 1 }],
			['another currency', { currency: 'krw' }],
		])('never marks an order PAID for %s', async (_name, extra) => {
			saved = [waiting(100)];
			paymentService.getSession.mockResolvedValue(session(extra));

			await expect(orderService.settlePaymentSession('cs_1')).rejects.toThrow();
			expect(orderModel.findOneAndUpdate).not.toHaveBeenCalled();
		});

		it('changes nothing while the buyer is still paying', async () => {
			saved = [waiting(100)];
			paymentService.getSession.mockResolvedValue(
				session({ isPaid: false, isOpen: true, paymentUrl: 'https://pay.test/1' }),
			);
			const group = await orderService.confirmPayment(buyerId, '10000001');

			expect(group.paymentUrl).toBe('https://pay.test/1');
			expect(orderModel.findOneAndUpdate).not.toHaveBeenCalled();
		});

		it('gives the stock back when the time to pay is over', async () => {
			saved = [waiting(100)];
			paymentService.getSession.mockResolvedValue(session({ isPaid: false }));
			await orderService.settlePaymentSession('cs_1');

			expect(orderModel.findOneAndUpdate.mock.calls[0][1].$set.paymentStatus).toBe(PaymentStatus.FAILED);
			expect(productModel.updateOne.mock.calls[0][1].$inc.productStock).toBe(1);
		});

		it('refunds a payment that arrives after the order was closed', async () => {
			saved = [waiting(100)];
			paymentService.getSession.mockResolvedValue(session());
			orderModel.findOneAndUpdate
				.mockReturnValueOnce(mockQuery(null))
				.mockReturnValueOnce(mockQuery({ ...saved[0], paymentIntentId: 'pi_1' }));
			await orderService.settlePaymentSession('cs_1');

			expect(paymentService.refund).toHaveBeenCalledWith('pi_1', 100, String(saved[0]._id));
			expect(liveService.publishSellerOrder).not.toHaveBeenCalled();
		});

		it('does not cancel an order that was paid a moment ago', async () => {
			saved = [waiting(100)];
			orderModel.findOne.mockReturnValue(mockQuery(saved[0]));
			paymentService.expireSession.mockResolvedValue(false);
			orderModel.findOneAndUpdate.mockReturnValue(mockQuery(saved[0]));
			paymentService.getSession.mockResolvedValue(session());

			await expect(orderService.cancelOrder(buyerId, saved[0]._id)).rejects.toThrow(Message.ALREADY_PAID);
		});
	});

	describe('order status', () => {
		const placed = {
			_id: 'orderId',
			orderStatus: OrderStatus.PLACED,
			paymentMethod: PaymentMethod.CARD,
			paymentStatus: PaymentStatus.PAID,
			paymentIntentId: 'pi_1',
			orderTotal: 80,
			orderItems: [{ productId: new ObjectId(), itemQuantity: 2, itemOptions: [] }],
		};

		beforeEach(() => orderModel.findOneAndUpdate.mockReturnValue(mockQuery(placed)));

		it('does not let a seller skip a step', async () => {
			orderModel.findOne.mockReturnValue(mockQuery(placed));
			const input = { _id: 'orderId', orderStatus: OrderStatus.DELIVERED } as any;

			await expect(orderService.updateOrderBySeller(sellerA as any, input)).rejects.toThrow(Message.WRONG_ORDER_STATUS);
		});

		it('refunds a paid order and returns the stock when the buyer cancels', async () => {
			orderModel.findOne.mockReturnValue(mockQuery(placed));
			await orderService.cancelOrder(buyerId, 'orderId' as any);

			expect(orderModel.findOneAndUpdate.mock.calls[0][1].$set).toMatchObject({
				orderStatus: OrderStatus.CANCELLED,
				paymentStatus: PaymentStatus.REFUND_PENDING,
			});
			expect(paymentService.refund).toHaveBeenCalledWith('pi_1', 80, 'orderId');
			expect(orderModel.updateOne.mock.calls[0][1]).toEqual({ paymentStatus: PaymentStatus.REFUNDED });
			expect(productModel.updateOne.mock.calls[0][1].$inc).toEqual({ productStock: 2, productSold: -2 });
		});

		it('keeps REFUND_PENDING when the provider does not refund', async () => {
			orderModel.findOne.mockReturnValue(mockQuery(placed));
			paymentService.refund.mockResolvedValue(false);
			await orderService.cancelOrder(buyerId, 'orderId' as any);

			expect(orderModel.updateOne).not.toHaveBeenCalled();
		});

		it('does not let an admin declare a card order paid', async () => {
			orderModel.findById = jest.fn(() => mockQuery({ ...placed, paymentStatus: PaymentStatus.UNPAID }));
			const input = { _id: 'orderId', paymentStatus: PaymentStatus.PAID } as any;

			await expect(orderService.updateOrderByAdmin(input)).rejects.toThrow(Message.NOT_ALLOWED_REQUEST);
		});

		it('does not cancel an order that is already on the road', async () => {
			orderModel.findOne.mockReturnValue(mockQuery({ ...placed, orderStatus: OrderStatus.ON_THE_ROAD }));

			await expect(orderService.cancelOrder(buyerId, 'orderId' as any)).rejects.toThrow(Message.WRONG_ORDER_STATUS);
		});
	});
});
