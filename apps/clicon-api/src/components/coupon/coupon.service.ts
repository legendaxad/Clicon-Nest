import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId } from 'mongoose';
import { Coupon, Coupons } from '../../libs/dto/coupon/coupon';
import { CouponInput, CouponsInquiry, CouponUpdate } from '../../libs/dto/coupon/coupon.input';
import { CouponStatus, CouponType } from '../../libs/enums/coupon.enum';
import { Message } from '../../libs/enums/common.enum';
import { roundMoney } from '../../libs/config';
import { T } from '../../libs/types/common';

export interface CouponCheck {
	coupon?: Coupon;
	discount: number;
	problem?: string;
}

@Injectable()
export class CouponService {
	constructor(@InjectModel('Coupon') private readonly couponModel: Model<Coupon>) {}

	/** used by the cart summary and by checkout: returns the discount or why the code does not work **/
	public async checkCoupon(couponCode: string, amount: number): Promise<CouponCheck> {
		const coupon = await this.couponModel
			.findOne({ couponCode: couponCode.trim().toUpperCase(), couponStatus: CouponStatus.ACTIVE })
			.lean()
			.exec();
		if (!coupon) return { discount: 0, problem: Message.NO_COUPON };
		if (coupon.couponExpiresAt && new Date(coupon.couponExpiresAt) < new Date())
			return { discount: 0, problem: Message.COUPON_EXPIRED };
		if (coupon.couponMaxUses > 0 && coupon.couponUsed >= coupon.couponMaxUses)
			return { discount: 0, problem: Message.COUPON_USED_UP };
		if (amount < coupon.couponMinAmount) return { discount: 0, problem: Message.COUPON_MIN_AMOUNT };

		const discount =
			coupon.couponType === CouponType.PERCENT
				? roundMoney((amount * coupon.couponValue) / 100)
				: Math.min(coupon.couponValue, amount);
		return { coupon: coupon as Coupon, discount: roundMoney(discount) };
	}

	/** atomic: two buyers can not take the last use at the same time **/
	public async useCoupon(couponId: ObjectId): Promise<boolean> {
		const result = await this.couponModel
			.updateOne(
				{
					_id: couponId,
					couponStatus: CouponStatus.ACTIVE,
					$or: [{ couponMaxUses: 0 }, { $expr: { $lt: ['$couponUsed', '$couponMaxUses'] } }],
				},
				{ $inc: { couponUsed: 1 } },
			)
			.exec();
		return result.modifiedCount === 1;
	}

	public async releaseCoupon(couponCode: string): Promise<void> {
		await this.couponModel.updateOne({ couponCode: couponCode, couponUsed: { $gt: 0 } }, { $inc: { couponUsed: -1 } });
	}

	/** ADMIN **/

	public async createCouponByAdmin(input: CouponInput): Promise<Coupon> {
		if (input.couponType === CouponType.PERCENT && input.couponValue > 90)
			throw new BadRequestException('A percent coupon can be at most 90%');
		try {
			return await this.couponModel.create(input);
		} catch (err) {
			console.log('Error, Service.createCouponByAdmin:', err.message);
			if (err.code === 11000) throw new BadRequestException(Message.USED_COUPON_CODE);
			throw new BadRequestException(Message.CREATE_FAILED);
		}
	}

	public async updateCouponByAdmin(input: CouponUpdate): Promise<Coupon> {
		const { _id, ...update } = input;
		const result = await this.couponModel.findByIdAndUpdate(_id, update, { returnDocument: 'after' }).exec();
		if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);
		return result;
	}

	public async getAllCouponsByAdmin(input: CouponsInquiry): Promise<Coupons> {
		const { couponStatus } = input.search;
		const match: T = {};
		if (couponStatus) match.couponStatus = couponStatus;

		const result = await this.couponModel
			.aggregate([
				{ $match: match },
				{ $sort: { createdAt: -1 } },
				{
					$facet: {
						list: [{ $skip: (input.page - 1) * input.limit }, { $limit: input.limit }],
						metaCounter: [{ $count: 'total' }],
					},
				},
			])
			.exec();
		if (!result.length) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		return result[0];
	}
}
