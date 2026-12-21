import { Schema } from 'mongoose';
import { CodeType } from '../libs/enums/code.enum';

/** only the hash of the code is kept, and MongoDB removes the record when it expires **/
const CodeSchema = new Schema(
	{
		codeType: {
			type: String,
			enum: CodeType,
			required: true,
		},

		codeHash: {
			type: String,
			required: true,
		},

		codeAttempts: {
			type: Number,
			default: 0,
		},

		expiresAt: {
			type: Date,
			required: true,
		},

		memberId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Member',
		},
	},
	{ timestamps: true, collection: 'codes' },
);

CodeSchema.index({ memberId: 1, codeType: 1 }, { unique: true });
CodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default CodeSchema;
