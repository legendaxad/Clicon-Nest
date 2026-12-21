import { Schema } from 'mongoose';
import { ReviewStatus } from '../libs/enums/review.enum';

/** one rating per product per delivered order (screen 30 "Leave a rating") **/
const ReviewSchema = new Schema(
	{
		reviewStatus: {
			type: String,
			enum: ReviewStatus,
			default: ReviewStatus.ACTIVE,
		},

		reviewRating: {
			type: Number,
			required: true,
			min: 1,
			max: 5,
		},

		reviewContent: {
			type: String,
			required: true,
		},

		reviewReply: {
			type: String,
		},

		repliedAt: {
			type: Date,
		},

		productId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Product',
		},

		orderId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Order',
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
	{ timestamps: true, collection: 'reviews' },
);

ReviewSchema.index({ memberId: 1, orderId: 1, productId: 1 }, { unique: true });
ReviewSchema.index({ productId: 1, reviewStatus: 1, createdAt: -1 });
ReviewSchema.index({ sellerId: 1, createdAt: -1 });

export default ReviewSchema;
