import { Schema } from 'mongoose';
import { PointType } from '../libs/enums/point.enum';

const PointHistorySchema = new Schema(
	{
		pointType: {
			type: String,
			enum: PointType,
			required: true,
		},

		/** plus for EARNED and RETURNED, minus for USED and REVOKED **/
		pointAmount: {
			type: Number,
			required: true,
		},

		orderId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Order',
		},

		orderCode: {
			type: String,
			required: true,
		},

		memberId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Member',
		},
	},
	{ timestamps: true, collection: 'pointHistories' },
);

/** one order can earn, use or return its points only once **/
PointHistorySchema.index({ orderId: 1, pointType: 1 }, { unique: true });
PointHistorySchema.index({ memberId: 1, createdAt: -1 });

export default PointHistorySchema;
