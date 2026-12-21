import { Schema } from 'mongoose';
import { MemberAuthType, MemberStatus, MemberType } from '../libs/enums/member.enum';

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
