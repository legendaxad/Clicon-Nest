import { Schema } from 'mongoose';
import { CardBrand, MemberAuthType, MemberStatus, MemberType } from '../libs/enums/member.enum';

/** saved billing and shipping address (same fields as the checkout address) **/
const MemberAddressSchema = new Schema(
	{
		firstName: { type: String, required: true },
		lastName: { type: String, required: true },
		companyName: { type: String },
		address: { type: String, required: true },
		country: { type: String, required: true },
		region: { type: String },
		city: { type: String, required: true },
		zipCode: { type: String },
		email: { type: String, required: true },
		phone: { type: String, required: true },
	},
	{ _id: false },
);

/** saved card: never the full number or the CVC, only what the card picture shows **/
const MemberCardSchema = new Schema(
	{
		cardBrand: { type: String, enum: CardBrand, required: true },
		cardLast4: { type: String, required: true },
		cardName: { type: String, required: true },
		cardExpiry: { type: String, required: true },
		createdAt: { type: Date, default: Date.now },
	},
	{ _id: true },
);

const MemberSchema = new Schema(
	{
		memberType: {
			type: String,
			enum: MemberType,
			default: MemberType.USER,
		},

		memberStatus: {
			type: String,
			enum: MemberStatus,
			default: MemberStatus.ACTIVE,
		},

		memberAuthType: {
			type: String,
			enum: MemberAuthType,
			default: MemberAuthType.EMAIL,
		},

		memberEmail: {
			type: String,
			index: { unique: true, sparse: true },
			lowercase: true,
			trim: true,
			required: true,
		},

		memberPassword: {
			type: String,
			select: false,
			required: true,
		},

		/** tokens made before this moment stop working **/
		passwordChangedAt: {
			type: Date,
		},

		memberFullName: {
			type: String,
			required: true,
		},

		memberPhone: {
			type: String,
		},

		memberImage: {
			type: String,
			default: '',
		},

		memberDesc: {
			type: String,
		},

		memberVerified: {
			type: Boolean,
			default: false,
		},

		/** SELLER STORE **/
		memberStoreName: {
			type: String,
			index: { unique: true, sparse: true },
		},

		memberStoreLogo: {
			type: String,
		},

		memberStoreDesc: {
			type: String,
		},

		/** COUNTERS **/
		memberProducts: {
			type: Number,
			default: 0,
		},

		memberSales: {
			type: Number,
			default: 0,
		},

		memberOrders: {
			type: Number,
			default: 0,
		},

		memberReviews: {
			type: Number,
			default: 0,
		},

		memberLikes: {
			type: Number,
			default: 0,
		},

		memberViews: {
			type: Number,
			default: 0,
		},

		memberFollowers: {
			type: Number,
			default: 0,
		},

		memberFollowings: {
			type: Number,
			default: 0,
		},

		/** loyalty points, every change is written to pointHistories **/
		memberPoints: {
			type: Number,
			default: 0,
		},

		/** customer id at the payment provider, holds the saved cards **/
		paymentCustomerId: {
			type: String,
		},

		memberBillingAddress: {
			type: MemberAddressSchema,
		},

		memberShippingAddress: {
			type: MemberAddressSchema,
		},

		memberCards: {
			type: [MemberCardSchema],
			default: [],
		},

		approvedAt: {
			type: Date,
		},

		deletedAt: {
			type: Date,
		},
	},
	{ timestamps: true, collection: 'members' },
);

export default MemberSchema;
