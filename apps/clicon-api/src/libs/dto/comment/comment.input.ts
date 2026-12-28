import { Field, InputType, Int } from '@nestjs/graphql';
import { IsMongoId, IsNotEmpty, Length, Max, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ObjectId } from 'mongoose';
import { CommentGroup } from '../../enums/comment.enum';

@InputType()
export class CommentInput {
	@IsNotEmpty()
	@Field(() => CommentGroup)
	commentGroup: CommentGroup;

	@IsNotEmpty()
	@Length(1, 1000)
	@Field(() => String)
	commentContent: string;

	@IsNotEmpty()
	@IsMongoId()
	@Field(() => String)
	commentRefId: ObjectId;

	memberId?: ObjectId;
}

@InputType()
class CMISearch {
	@IsNotEmpty()
	@IsMongoId()
	@Field(() => String)
	commentRefId: ObjectId;
}

@InputType()
export class CommentsInquiry {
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
	@Type(() => CMISearch)
	@Field(() => CMISearch)
	search: CMISearch;
}
