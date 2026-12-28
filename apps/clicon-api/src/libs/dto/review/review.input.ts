import { Field, InputType, Int } from '@nestjs/graphql';
import { IsIn, IsInt, IsMongoId, IsNotEmpty, IsOptional, Length, Max, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ObjectId } from 'mongoose';
import { ReviewStatus } from '../../enums/review.enum';
import { Direction } from '../../enums/common.enum';
import { availableReviewSorts } from '../../config';

@InputType()
export class ReviewInput {
	@IsNotEmpty()
	@IsMongoId()
	@Field(() => String)
	orderId: string;

	@IsNotEmpty()
	@IsMongoId()
	@Field(() => String)
	productId: string;

	@IsNotEmpty()
	@IsInt()
	@Min(1)
	@Max(5)
	@Field(() => Int)
	reviewRating: number;

	@IsNotEmpty()
	@Length(5, 1000)
	@Field(() => String)
	reviewContent: string;

	memberId?: ObjectId;
}

@InputType()
class RISearch {
	@IsNotEmpty()
	@IsMongoId()
	@Field(() => String)
	productId: string;

	@IsOptional()
	@IsInt()
	@Min(1)
	@Max(5)
	@Field(() => Int, { nullable: true })
	reviewRating?: number;
}

@InputType()
export class ReviewsInquiry {
	@IsNotEmpty()
	@Min(1)
	@Field(() => Int)
	page: number;

	@IsNotEmpty()
	@Min(1)
	@Max(50)
	@Field(() => Int)
	limit: number;

	@IsOptional()
	@IsIn(availableReviewSorts)
	@Field(() => String, { nullable: true })
	sort?: string;

	@IsOptional()
	@Field(() => Direction, { nullable: true })
	direction?: Direction;

	@IsNotEmpty()
	@ValidateNested()
	@Type(() => RISearch)
	@Field(() => RISearch)
	search: RISearch;
}

@InputType()
export class SellerReviewsInquiry {
	@IsNotEmpty()
	@Min(1)
	@Field(() => Int)
	page: number;

	@IsNotEmpty()
	@Min(1)
	@Max(50)
	@Field(() => Int)
	limit: number;

	@IsOptional()
	@Field(() => Boolean, { nullable: true })
	notReplied?: boolean;
}

@InputType()
class ARISearch {
	@IsOptional()
	@Field(() => ReviewStatus, { nullable: true })
	reviewStatus?: ReviewStatus;

	@IsOptional()
	@IsInt()
	@Min(1)
	@Max(5)
	@Field(() => Int, { nullable: true })
	reviewRating?: number;
}

@InputType()
export class AllReviewsInquiry {
	@IsNotEmpty()
	@Min(1)
	@Field(() => Int)
	page: number;

	@IsNotEmpty()
	@Min(1)
	@Max(50)
	@Field(() => Int)
	limit: number;

	@IsNotEmpty()
	@ValidateNested()
	@Type(() => ARISearch)
	@Field(() => ARISearch)
	search: ARISearch;
}
