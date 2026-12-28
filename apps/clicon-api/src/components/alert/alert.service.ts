import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId } from 'mongoose';
import { Alert } from '../../libs/dto/alert/alert';
import { AlertInput } from '../../libs/dto/alert/alert.input';
import { AlertType, NotificationType } from '../../libs/enums/notification.enum';
import { ProductStatus } from '../../libs/enums/product.enum';
import { Message } from '../../libs/enums/common.enum';
import { MAX_ALERTS, shapeIntoMongoObjectId } from '../../libs/config';
import { T } from '../../libs/types/common';
import { NotificationService } from '../notification/notification.service';
import { MailService } from '../mail/mail.service';

@Injectable()
export class AlertService {
	constructor(
		@InjectModel('Alert') private readonly alertModel: Model<Alert>,
		@InjectModel('Product') private readonly productModel: Model<T>,
		@InjectModel('Member') private readonly memberModel: Model<T>,
		private notificationService: NotificationService,
		private mailService: MailService,
	) {}

	/** asking again renews the alert with today's price **/
	public async createAlert(input: AlertInput): Promise<Alert> {
		const { memberId, productId, alertType } = input;
		const product = await this.productModel
			.findOne({ _id: productId, productStatus: ProductStatus.ACTIVE })
			.lean()
			.exec();
		if (!product) throw new InternalServerErrorException(Message.NO_DATA_FOUND);
		if (alertType === AlertType.RESTOCK && product.productStock > 0) {
			throw new BadRequestException(Message.ALREADY_IN_STOCK);
		}
		if ((await this.alertModel.countDocuments({ memberId: memberId }).exec()) >= MAX_ALERTS) {
			throw new BadRequestException(Message.ALERT_LIMIT);
		}

		const alertPrice = alertType === AlertType.PRICE_DROP ? this.getFinalPrice(product) : undefined;
		return await this.alertModel
			.findOneAndUpdate(
				{ memberId: memberId, productId: productId, alertType: alertType },
				{ $set: { alertPrice: alertPrice } },
				{ upsert: true, returnDocument: 'after' },
			)
			.lean()
			.exec();
	}

	public async removeAlert(memberId: ObjectId, alertId: ObjectId): Promise<Alert> {
		const result: Alert = await this.alertModel.findOneAndDelete({ _id: alertId, memberId: memberId }).lean().exec();
		if (!result) throw new InternalServerErrorException(Message.REMOVE_FAILED);
		return result;
	}

	public async getMyAlerts(memberId: ObjectId): Promise<Alert[]> {
		return await this.alertModel
			.aggregate([
				{ $match: { memberId: shapeIntoMongoObjectId(memberId) } },
				{ $sort: { createdAt: -1 } },
				{ $lookup: { from: 'products', localField: 'productId', foreignField: '_id', as: 'productData' } },
				{ $unwind: '$productData' },
				{ $match: { 'productData.productStatus': ProductStatus.ACTIVE } },
			])
			.exec();
	}

	/** called after a price or stock change: sends every alert that is due, each one a single time **/
	public async checkProducts(productIds: ObjectId[]): Promise<void> {
		try {
			for (const productId of [...new Set(productIds.map((ele) => String(ele)))]) await this.checkProduct(productId);
		} catch (err) {
			console.log('Error, checkProducts:', err instanceof Error ? err.message : err);
		}
	}

	private async checkProduct(productId: string): Promise<void> {
		const product = await this.productModel
			.findOne({ _id: productId, productStatus: ProductStatus.ACTIVE })
			.lean()
			.exec();
		if (!product) return;

		const price = this.getFinalPrice(product);
		const due: T[] = [{ alertType: AlertType.PRICE_DROP, alertPrice: { $gt: price } }];
		if (product.productStock > 0) due.push({ alertType: AlertType.RESTOCK });

		const alerts = await this.alertModel.find({ productId: product._id, $or: due }).lean().exec();
		for (const alert of alerts) {
			// whoever deletes the alert sends it, so two changes at once do not send it twice
			const taken = await this.alertModel.deleteOne({ _id: alert._id }).exec();
			if (taken.deletedCount) await this.sendAlert(alert, product, price);
		}
	}

	private async sendAlert(alert: Alert, product: T, price: number): Promise<void> {
		const isPrice = alert.alertType === AlertType.PRICE_DROP;
		await this.notificationService.createNotification({
			notificationType: isPrice ? NotificationType.PRICE_DROP : NotificationType.RESTOCK,
			notificationTitle: product.productTitle,
			notificationImage: product.productImages?.[0],
			notificationPrice: price,
			productId: product._id,
			receiverId: alert.memberId,
		});

		const member = await this.memberModel.findById(alert.memberId).select('memberEmail memberFullName').lean().exec();
		if (!member) return;
		await this.mailService.sendNews(
			member.memberEmail,
			isPrice ? 'The price dropped on Clicon' : 'Back in stock on Clicon',
			product.productTitle,
			isPrice
				? `Hi ${member.memberFullName}, a product you follow now costs $${price.toFixed(2)} instead of $${alert.alertPrice.toFixed(2)}.`
				: `Hi ${member.memberFullName}, a product you were waiting for can be ordered again for $${price.toFixed(2)}.`,
			`/shop/detail?id=${product._id}`,
		);
	}

	private getFinalPrice(product: T): number {
		return product.productSalePrice ?? product.productPrice;
	}
}
