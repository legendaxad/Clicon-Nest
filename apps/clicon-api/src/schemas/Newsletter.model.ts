import { Schema } from 'mongoose';

const NewsletterSchema = new Schema(
	{
		newsletterEmail: {
			type: String,
			required: true,
			unique: true,
			lowercase: true,
			trim: true,
		},

		memberId: {
			type: Schema.Types.ObjectId,
			ref: 'Member',
		},
	},
	{ timestamps: true, collection: 'newsletters' },
);

export default NewsletterSchema;
