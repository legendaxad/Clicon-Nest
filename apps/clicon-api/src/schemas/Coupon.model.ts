import { Schema } from 'mongoose';
import { CouponStatus, CouponType } from '../libs/enums/coupon.enum';

const CouponSchema = new Schema(
	{
		couponCode: {
			type: String,
			required: true,
			unique: true,
			uppercase: true,
			trim: true,
		},

		couponStatus: {
			type: String,
			enum: CouponStatus,
			default: CouponStatus.ACTIVE,
		},

		couponType: {
			type: String,
			enum: CouponType,
			default: CouponType.PERCENT,
		},

		couponValue: {
			type: Number,
			required: true,
		},

		couponMinAmount: {
			type: Number,
			default: 0,
		},

		couponMaxUses: {
			type: Number,
			default: 0, // 0 => no limit
		},

		couponUsed: {
			type: Number,
			default: 0,
		},

		couponDesc: {
			type: String,
		},

		couponExpiresAt: {
			type: Date,
		},

		memberId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Member',
		},
	},
	{ timestamps: true, collection: 'coupons' },
);

export default CouponSchema;
