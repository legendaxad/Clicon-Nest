import { Field, Float, InputType, Int } from '@nestjs/graphql';
import { IsInt, IsNotEmpty, IsOptional, Length, Matches, Max, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ObjectId } from 'mongoose';
import { CouponStatus, CouponType } from '../../enums/coupon.enum';

@InputType()
export class CouponInput {
	@IsNotEmpty()
	@Matches(/^[A-Za-z0-9_-]{3,30}$/, { message: 'couponCode can use letters, numbers, - and _' })
	@Field(() => String)
	couponCode: string;

	@IsNotEmpty()
	@Field(() => CouponType)
	couponType: CouponType;

	@IsNotEmpty()
	@Min(1)
	@Max(100000)
	@Field(() => Float)
	couponValue: number;

	@IsOptional()
	@Min(0)
	@Field(() => Float, { nullable: true })
	couponMinAmount?: number;

	@IsOptional()
	@IsInt()
	@Min(0)
	@Field(() => Int, { nullable: true })
	couponMaxUses?: number;

	@IsOptional()
	@Length(1, 200)
	@Field(() => String, { nullable: true })
	couponDesc?: string;

	@IsOptional()
	@Field(() => Date, { nullable: true })
	couponExpiresAt?: Date;

	memberId?: ObjectId;
}

@InputType()
export class CouponUpdate {
	@IsNotEmpty()
	@Field(() => String)
	_id: ObjectId;

	@IsOptional()
	@Field(() => CouponStatus, { nullable: true })
	couponStatus?: CouponStatus;

	@IsOptional()
	@Min(1)
	@Max(100000)
	@Field(() => Float, { nullable: true })
	couponValue?: number;

	@IsOptional()
	@Min(0)
	@Field(() => Float, { nullable: true })
	couponMinAmount?: number;

	@IsOptional()
	@IsInt()
	@Min(0)
	@Field(() => Int, { nullable: true })
	couponMaxUses?: number;

	@IsOptional()
	@Length(1, 200)
	@Field(() => String, { nullable: true })
	couponDesc?: string;

	@IsOptional()
	@Field(() => Date, { nullable: true })
	couponExpiresAt?: Date;
}

@InputType()
class CISearch {
	@IsOptional()
	@Field(() => CouponStatus, { nullable: true })
	couponStatus?: CouponStatus;
}

@InputType()
export class CouponsInquiry {
	@IsNotEmpty()
	@Min(1)
	@Field(() => Int)
	page: number;

	@IsNotEmpty()
	@Min(1)
	@Max(100)
	@Field(() => Int)
	limit: number;

	@IsNotEmpty()
	@ValidateNested()
	@Type(() => CISearch)
	@Field(() => CISearch)
	search: CISearch;
}
