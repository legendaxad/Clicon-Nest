import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId } from 'mongoose';
import { MyPoints, PointHistory } from '../../libs/dto/point/point';
import { OrdinaryInquiry } from '../../libs/dto/product/product.input';
import { PointType } from '../../libs/enums/point.enum';
import { Message } from '../../libs/enums/common.enum';
import {
	POINTS_FOR_ONE_DOLLAR,
	POINTS_MAX_SHARE,
	POINTS_PER_DOLLAR_SPENT,
	roundMoney,
	shapeIntoMongoObjectId,
} from '../../libs/config';
import { T } from '../../libs/types/common';

export interface PointUse {
	points: number;
	discount: number;
}

@Injectable()
export class PointService {
	constructor(
		@InjectModel('Member') private readonly memberModel: Model<T>,
		@InjectModel('PointHistory') private readonly pointHistoryModel: Model<PointHistory>,
	) {}

	/** CART **/

	public async getBalance(memberId: ObjectId): Promise<number> {
		const member = await this.memberModel.findById(memberId).select('memberPoints').lean().exec();
		return member?.memberPoints ?? 0;
	}

	/** the most points this cart can take; amount = products after the coupon, without shipping **/
	public getPointUse(balance: number, amount: number): PointUse {
		const limit = Math.floor(roundMoney(amount * POINTS_MAX_SHARE) * POINTS_FOR_ONE_DOLLAR);
		const points = Math.max(0, Math.min(balance, limit));
		return { points: points, discount: this.getPointsValue(points) };
	}

	public getPointsValue(points: number): number {
		return roundMoney(points / POINTS_FOR_ONE_DOLLAR);
	}

	/** ORDER **/

	/** atomic: the balance is in the filter, so two orders can not spend the same points **/
	public async takePoints(memberId: ObjectId, points: number): Promise<boolean> {
		const result = await this.memberModel
			.updateOne({ _id: memberId, memberPoints: { $gte: points } }, { $inc: { memberPoints: -points } })
			.exec();
		return result.modifiedCount === 1;
	}

	/** gives points back when the order itself could not be saved **/
	public async giveBackPoints(memberId: ObjectId, points: number): Promise<void> {
		await this.memberModel.updateOne({ _id: memberId }, { $inc: { memberPoints: points } }).exec();
	}

	/** the balance was already changed by takePoints **/
	public async recordUsed(order: T): Promise<void> {
		if (order.orderPoints) await this.addHistory(order, PointType.USED, -order.orderPoints);
	}

	public async earnPoints(order: T): Promise<void> {
		const products = roundMoney(order.orderTotal - order.orderShipping);
		const points = Math.floor(products * POINTS_PER_DOLLAR_SPENT);
		if (points < 1) return;
		if (await this.addHistory(order, PointType.EARNED, points)) await this.giveBackPoints(order.memberId, points);
	}

	/** a cancelled order returns the points it spent and loses the points it earned **/
	public async settleCancelled(order: T): Promise<void> {
		if (order.orderPoints && (await this.addHistory(order, PointType.RETURNED, order.orderPoints))) {
			await this.giveBackPoints(order.memberId, order.orderPoints);
		}

		const earned = await this.pointHistoryModel
			.findOne({ orderId: order._id, pointType: PointType.EARNED })
			.lean()
			.exec();
		if (earned && (await this.addHistory(order, PointType.REVOKED, -earned.pointAmount))) {
			await this.memberModel
				.updateOne(
					{ _id: order.memberId },
					[{ $set: { memberPoints: { $max: [0, { $subtract: ['$memberPoints', earned.pointAmount] }] } } }],
					{ updatePipeline: true },
				)
				.exec();
		}
	}

	/** false when this order already has this entry (unique index) **/
	private async addHistory(order: T, pointType: PointType, pointAmount: number): Promise<boolean> {
		try {
			await this.pointHistoryModel.create({
				pointType: pointType,
				pointAmount: pointAmount,
				orderId: order._id,
				orderCode: order.orderCode,
				memberId: order.memberId,
			});
			return true;
		} catch (err) {
			if (err.code === 11000) return false;
			throw err;
		}
	}

	/** BUYER **/

	public async getMyPoints(memberId: ObjectId, input: OrdinaryInquiry): Promise<MyPoints> {
		const [memberPoints, result] = await Promise.all([
			this.getBalance(memberId),
			this.pointHistoryModel
				.aggregate([
					{ $match: { memberId: shapeIntoMongoObjectId(memberId) } },
					{ $sort: { createdAt: -1, _id: -1 } },
					{
						$facet: {
							list: [{ $skip: (input.page - 1) * input.limit }, { $limit: input.limit }],
							metaCounter: [{ $count: 'total' }],
						},
					},
				])
				.exec(),
		]);
		if (!result.length) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		return { memberPoints, pointsValue: this.getPointsValue(memberPoints), ...result[0] };
	}
}
