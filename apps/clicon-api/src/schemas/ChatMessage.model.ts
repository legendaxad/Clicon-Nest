import { Schema } from 'mongoose';

const ChatMessageSchema = new Schema(
	{
		messageText: {
			type: String,
			required: true,
		},

		memberId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Member',
		},
	},
	{ timestamps: true, collection: 'chatMessages' },
);

ChatMessageSchema.index({ createdAt: -1, _id: -1 });

export default ChatMessageSchema;
