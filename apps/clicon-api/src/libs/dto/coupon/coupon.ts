import { Field, Float, Int, ObjectType } from '@nestjs/graphql';
import { ObjectId } from 'mongoose';
import { CouponStatus, CouponType } from '../../enums/coupon.enum';
import { TotalCounter } from '../member/member';

@ObjectType()
export class Coupon {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => String)
	couponCode: string;

	@Field(() => CouponStatus)
	couponStatus: CouponStatus;

	@Field(() => CouponType)
	couponType: CouponType;

	@Field(() => Float)
	couponValue: number;

	@Field(() => Float)
	couponMinAmount: number;

	@Field(() => Int)
	couponMaxUses: number;

	@Field(() => Int)
	couponUsed: number;

	@Field(() => String, { nullable: true })
	couponDesc?: string;

	@Field(() => Date, { nullable: true })
	couponExpiresAt?: Date;

	@Field(() => String)
	memberId: ObjectId;

	@Field(() => Date)
	createdAt: Date;

	@Field(() => Date)
	updatedAt: Date;
}

@ObjectType()
export class Coupons {
	@Field(() => [Coupon])
	list: Coupon[];

	@Field(() => [TotalCounter], { nullable: true })
	metaCounter: TotalCounter[];
}
