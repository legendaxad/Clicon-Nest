import { Schema } from 'mongoose';
import { AlertType } from '../libs/enums/notification.enum';

const AlertSchema = new Schema(
	{
		alertType: {
			type: String,
			enum: AlertType,
			required: true,
		},

		/** the price when the shopper asked; the alert goes out below it **/
		alertPrice: {
			type: Number,
		},

		productId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Product',
		},

		memberId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Member',
		},
	},
	{ timestamps: true, collection: 'alerts' },
);

AlertSchema.index({ memberId: 1, productId: 1, alertType: 1 }, { unique: true });
AlertSchema.index({ productId: 1, alertType: 1 });

export default AlertSchema;
