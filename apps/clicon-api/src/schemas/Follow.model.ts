import { Schema } from 'mongoose';

/** a buyer (followerId) follows a store (followingId, a SELLER member) **/
const FollowSchema = new Schema(
	{
		followingId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Member',
		},

		followerId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Member',
		},
	},
	{ timestamps: true, collection: 'follows' },
);

FollowSchema.index({ followingId: 1, followerId: 1 }, { unique: true });
FollowSchema.index({ followerId: 1, createdAt: -1 });

export default FollowSchema;
