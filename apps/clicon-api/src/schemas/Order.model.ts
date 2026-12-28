import { Schema } from 'mongoose';
import { OrderStatus, PaymentMethod, PaymentStatus, ShippingMethod } from '../libs/enums/order.enum';

const OrderItemSchema = new Schema(
	{
		productId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Product',
		},

		itemTitle: {
			type: String,
			required: true,
		},

		itemImage: {
			type: String,
		},

		itemSku: {
			type: String,
		},

		itemPrice: {
			type: Number,
			required: true,
		},

		itemQuantity: {
			type: Number,
			required: true,
		},

		itemOptions: [
			{
				_id: false,
				optionGroup: String,
				optionValue: String,
			},
		],
	},
	{ _id: false },
);

const OrderAddressSchema = new Schema(
	{
		firstName: { type: String, required: true },
		lastName: { type: String, required: true },
		companyName: { type: String },
		address: { type: String, required: true },
		country: { type: String, required: true },
		region: { type: String },
		city: { type: String, required: true },
		zipCode: { type: String },
		email: { type: String, required: true, lowercase: true, trim: true },
		phone: { type: String, required: true },
	},
	{ _id: false },
);

const OrderActivitySchema = new Schema(
	{
		activityStatus: { type: String, enum: OrderStatus, required: true },
		activityText: { type: String, required: true },
		createdAt: { type: Date, default: Date.now },
	},
	{ _id: false },
);

/** one order per seller, orders of one checkout share orderGroupCode **/
const OrderSchema = new Schema(
	{
		orderCode: {
			type: String,
			required: true,
			unique: true,
		},

		orderGroupCode: {
			type: String,
			required: true,
			index: true,
		},

		orderStatus: {
			type: String,
			enum: OrderStatus,
			default: OrderStatus.PLACED,
		},

		paymentMethod: {
			type: String,
			enum: PaymentMethod,
			required: true,
		},

		paymentStatus: {
			type: String,
			enum: PaymentStatus,
			default: PaymentStatus.UNPAID,
		},

		/** the payment provider's own ids, never sent to the browser **/
		paymentSessionId: {
			type: String,
			index: { sparse: true },
		},

		paymentIntentId: {
			type: String,
		},

		paidAt: {
			type: Date,
		},

		orderPaymentCard: {
			type: String, // only the last 4 digits, the card itself is never stored
		},

		orderItems: {
			type: [OrderItemSchema],
			required: true,
		},

		orderSubtotal: {
			type: Number,
			required: true,
		},

		orderDiscount: {
			type: Number,
			default: 0,
		},

		orderShipping: {
			type: Number,
			default: 0,
		},

		shippingMethod: {
			type: String,
			enum: ShippingMethod,
			default: ShippingMethod.STANDARD,
		},

		/** loyalty points spent on this order and what they were worth **/
		orderPoints: {
			type: Number,
			default: 0,
		},

		orderPointsDiscount: {
			type: Number,
			default: 0,
		},

		orderTotal: {
			type: Number,
			required: true,
		},

		orderCoupon: {
			type: String,
		},

		orderAddress: {
			type: OrderAddressSchema,
			required: true,
		},

		orderNote: {
			type: String,
		},

		orderActivities: {
			type: [OrderActivitySchema],
			default: [],
		},

		expectedAt: {
			type: Date,
		},

		deliveredAt: {
			type: Date,
		},

		cancelledAt: {
			type: Date,
		},

		memberId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Member',
		},

		sellerId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Member',
		},
	},
	{ timestamps: true, collection: 'orders' },
);

OrderSchema.index({ memberId: 1, createdAt: -1 });
OrderSchema.index({ sellerId: 1, orderStatus: 1, createdAt: -1 });
OrderSchema.index({ paymentStatus: 1, createdAt: 1 });
OrderSchema.index({ 'orderItems.productId': 1 });

export default OrderSchema;
