import { Field, Float, ObjectType } from '@nestjs/graphql';
import { ObjectId } from 'mongoose';
import { NotificationStatus, NotificationType } from '../../enums/notification.enum';
import { OrderStatus } from '../../enums/order.enum';
import { TotalCounter } from '../member/member';

@ObjectType()
export class Notification {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => NotificationType)
	notificationType: NotificationType;

	@Field(() => NotificationStatus)
	notificationStatus: NotificationStatus;

	@Field(() => String)
	notificationTitle: string;

	@Field(() => String, { nullable: true })
	notificationImage?: string;

	@Field(() => Float, { nullable: true })
	notificationPrice?: number;

	@Field(() => OrderStatus, { nullable: true })
	orderStatus?: OrderStatus;

	@Field(() => String, { nullable: true })
	productId?: ObjectId;

	@Field(() => String, { nullable: true })
	orderId?: ObjectId;

	receiverId: ObjectId;

	@Field(() => Date)
	createdAt: Date;
}

@ObjectType()
export class Notifications {
	@Field(() => [Notification])
	list: Notification[];

	@Field(() => [TotalCounter], { nullable: true })
	metaCounter: TotalCounter[];

	/** not read yet **/
	@Field(() => [TotalCounter], { nullable: true })
	waitCounter: TotalCounter[];
}
