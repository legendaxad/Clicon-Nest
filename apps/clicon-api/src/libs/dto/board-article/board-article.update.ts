import { Field, InputType } from '@nestjs/graphql';
import { ArrayMaxSize, IsNotEmpty, IsOptional, Length } from 'class-validator';
import { ObjectId } from 'mongoose';
import { BoardArticleCategory, BoardArticleStatus } from '../../enums/board-article.enum';

@InputType()
export class BoardArticleUpdate {
	@IsNotEmpty()
	@Field(() => String)
	_id: ObjectId;

	@IsOptional()
	@Field(() => BoardArticleCategory, { nullable: true })
	articleCategory?: BoardArticleCategory;

	@IsOptional()
	@Field(() => BoardArticleStatus, { nullable: true })
	articleStatus?: BoardArticleStatus;

	@IsOptional()
	@Length(3, 120)
	@Field(() => String, { nullable: true })
	articleTitle?: string;

	@IsOptional()
	@Length(10, 300)
	@Field(() => String, { nullable: true })
	articleSummary?: string;

	@IsOptional()
	@Length(20, 20000)
	@Field(() => String, { nullable: true })
	articleContent?: string;

	@IsOptional()
	@Field(() => String, { nullable: true })
	articleImage?: string;

	@IsOptional()
	@ArrayMaxSize(10)
	@Field(() => [String], { nullable: true })
	articleTags?: string[];
}
