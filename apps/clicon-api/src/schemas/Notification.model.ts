import { Schema } from 'mongoose';
import { NotificationStatus, NotificationType } from '../libs/enums/notification.enum';
import { OrderStatus } from '../libs/enums/order.enum';

/** the website writes the sentence in the reader's language, so only the facts are saved **/
const NotificationSchema = new Schema(
	{
		notificationType: {
			type: String,
			enum: NotificationType,
			required: true,
		},

		notificationStatus: {
			type: String,
			enum: NotificationStatus,
			default: NotificationStatus.WAIT,
		},

		/** product title or order code **/
		notificationTitle: {
			type: String,
			required: true,
		},

		notificationImage: {
			type: String,
		},

		notificationPrice: {
			type: Number,
		},

		orderStatus: {
			type: String,
			enum: OrderStatus,
		},

		productId: {
			type: Schema.Types.ObjectId,
			ref: 'Product',
		},

		orderId: {
			type: Schema.Types.ObjectId,
			ref: 'Order',
		},

		receiverId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Member',
		},
	},
	{ timestamps: true, collection: 'notifications' },
);

NotificationSchema.index({ receiverId: 1, notificationStatus: 1, createdAt: -1 });

export default NotificationSchema;
