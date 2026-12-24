import { ObjectId } from 'bson';
import { OrderService } from './order.service';
import { OrderStatus, PaymentMethod, PaymentStatus } from '../../libs/enums/order.enum';
import { ProductStatus } from '../../libs/enums/product.enum';
import { MemberStatus } from '../../libs/enums/member.enum';
import { Message } from '../../libs/enums/common.enum';
import { mockQuery } from '../../libs/test/mockQuery';

describe('OrderService', () => {
	const buyerId: any = new ObjectId();
	const sellerA = new ObjectId();
	const sellerB = new ObjectId();
	let products: any[], productModel: any, orderModel: any, couponService: any, orderService: OrderService;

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
		let saved: any[] = [];
		orderModel = {
			exists: jest.fn().mockResolvedValue(null),
			insertMany: jest.fn(async (docs) => {
				saved = docs;
				return docs.map((ele: any) => ({ toObject: () => ele }));
			}),
			aggregate: jest.fn(() => mockQuery(saved)),
			findOne: jest.fn(),
			findOneAndUpdate: jest.fn(() => mockQuery({ _id: 'orderId' })),
		};
		couponService = { checkCoupon: jest.fn(), useCoupon: jest.fn(), releaseCoupon: jest.fn() };
		const liveService = {
			publishSellerOrder: jest.fn(),
			publishActivity: jest.fn(),
			publishStock: jest.fn(),
			publishOrderStatus: jest.fn(),
		};
		orderService = new OrderService(
			orderModel,
			productModel,
			{ findById: jest.fn(() => mockQuery(null)) } as any,
			couponService,
			liveService as any,
			{ memberStatsEditor: jest.fn() } as any,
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

		it('takes no stock when the card is declined', async () => {
			products = [makeProduct(sellerA, 100)];
			const card = { cardNumber: '4000 0000 0000 0002', cardExpiry: '12/90' };

			await expect(orderService.createOrder(checkout({ paymentMethod: PaymentMethod.CARD, card }))).rejects.toThrow(
				Message.PAYMENT_DECLINED,
			);
			expect(productModel.updateOne).not.toHaveBeenCalled();
		});
	});

	describe('order status', () => {
		const placed = {
			_id: 'orderId',
			orderStatus: OrderStatus.PLACED,
			paymentMethod: PaymentMethod.CARD,
			paymentStatus: PaymentStatus.PAID,
			orderItems: [{ productId: new ObjectId(), itemQuantity: 2, itemOptions: [] }],
		};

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
				paymentStatus: PaymentStatus.REFUNDED,
			});
			expect(productModel.updateOne.mock.calls[0][1].$inc).toEqual({ productStock: 2, productSold: -2 });
		});

		it('does not cancel an order that is already on the road', async () => {
			orderModel.findOne.mockReturnValue(mockQuery({ ...placed, orderStatus: OrderStatus.ON_THE_ROAD }));

			await expect(orderService.cancelOrder(buyerId, 'orderId' as any)).rejects.toThrow(Message.WRONG_ORDER_STATUS);
		});
	});
});
