import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId } from 'mongoose';
import { Notification, Notifications } from '../../libs/dto/notification/notification';
import { OrdinaryInquiry } from '../../libs/dto/product/product.input';
import { NotificationStatus } from '../../libs/enums/notification.enum';
import { Message } from '../../libs/enums/common.enum';
import { shapeIntoMongoObjectId } from '../../libs/config';

@Injectable()
export class NotificationService {
	constructor(@InjectModel('Notification') private readonly notificationModel: Model<Notification>) {}

	/** a notification that fails must never break the order or product change behind it **/
	public async createNotification(input: Partial<Notification>): Promise<void> {
		try {
			await this.notificationModel.create(input);
		} catch (err) {
			console.log('Error, createNotification:', err instanceof Error ? err.message : err);
		}
	}

	public async getMyNotifications(memberId: ObjectId, input: OrdinaryInquiry): Promise<Notifications> {
		const result = await this.notificationModel
			.aggregate([
				{ $match: { receiverId: shapeIntoMongoObjectId(memberId) } },
				{ $sort: { createdAt: -1, _id: -1 } },
				{
					$facet: {
						list: [{ $skip: (input.page - 1) * input.limit }, { $limit: input.limit }],
						metaCounter: [{ $count: 'total' }],
						waitCounter: [{ $match: { notificationStatus: NotificationStatus.WAIT } }, { $count: 'total' }],
					},
				},
			])
			.exec();
		if (!result.length) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		return result[0];
	}

	public async readMyNotifications(memberId: ObjectId): Promise<number> {
		const result = await this.notificationModel
			.updateMany(
				{ receiverId: memberId, notificationStatus: NotificationStatus.WAIT },
				{ notificationStatus: NotificationStatus.READ },
			)
			.exec();
		return result.modifiedCount;
	}
}
