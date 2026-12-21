import { Schema } from 'mongoose';
import { InquiryStatus } from '../libs/enums/inquiry.enum';

const InquirySchema = new Schema(
	{
		inquiryStatus: {
			type: String,
			enum: InquiryStatus,
			default: InquiryStatus.NEW,
		},

		inquiryName: {
			type: String,
			required: true,
		},

		inquiryEmail: {
			type: String,
			required: true,
			lowercase: true,
		},

		inquirySubject: {
			type: String,
			required: true,
		},

		inquiryMessage: {
			type: String,
			required: true,
		},

		memberId: {
			type: Schema.Types.ObjectId,
			ref: 'Member',
		},
	},
	{ timestamps: true, collection: 'inquiries' },
);

InquirySchema.index({ inquiryStatus: 1, createdAt: -1 });

export default InquirySchema;
