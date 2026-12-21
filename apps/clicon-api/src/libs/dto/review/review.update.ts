import { Field, InputType, Int } from '@nestjs/graphql';
import { ReviewStatus } from '../../enums/review.enum';
import { IsInt, IsMongoId, IsNotEmpty, IsOptional, Length, Max, Min } from 'class-validator';

@InputType()
export class ReviewUpdate {
	@IsNotEmpty()
	@IsMongoId()
	@Field(() => String)
	_id: string;

	@IsOptional()
	@IsInt()
	@Min(1)
	@Max(5)
	@Field(() => Int, { nullable: true })
	reviewRating?: number;

	@IsOptional()
	@Length(5, 1000)
	@Field(() => String, { nullable: true })
	reviewContent?: string;
}

@InputType()
export class ReviewReplyInput {
	@IsNotEmpty()
	@IsMongoId()
	@Field(() => String)
	_id: string;

	@IsNotEmpty()
	@Length(2, 1000)
	@Field(() => String)
	reviewReply: string;
}

@InputType()
export class ReviewUpdateByAdmin {
	@IsNotEmpty()
	@IsMongoId()
	@Field(() => String)
	_id: string;

	@IsNotEmpty()
	@Field(() => ReviewStatus)
	reviewStatus: ReviewStatus;
}
