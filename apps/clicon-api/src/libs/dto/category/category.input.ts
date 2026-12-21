import { Field, InputType, Int } from '@nestjs/graphql';
import { IsIn, IsNotEmpty, IsOptional, Length, Min } from 'class-validator';
import { ObjectId } from 'mongoose';
import { CategoryStatus } from '../../enums/category.enum';
import { availableCategorySorts } from '../../config';
import { Direction } from '../../enums/common.enum';

@InputType()
export class CategoryInput {
	@IsNotEmpty()
	@Length(2, 60)
	@Field(() => String)
	categoryName: string;

	@IsOptional()
	@Field(() => String, { nullable: true })
	categoryImage?: string;

	@IsOptional()
	@Length(2, 300)
	@Field(() => String, { nullable: true })
	categoryDesc?: string;

	@IsOptional()
	@Field(() => String, { nullable: true })
	categoryParentId?: ObjectId;

	@IsOptional()
	@Min(0)
	@Field(() => Int, { nullable: true })
	categoryOrder?: number;

	categorySlug?: string;
}

@InputType()
export class CategoriesInquiry {
	@IsOptional()
	@IsIn(availableCategorySorts)
	@Field(() => String, { nullable: true })
	sort?: string;

	@IsOptional()
	@Field(() => Direction, { nullable: true })
	direction?: Direction;

	@IsOptional()
	@Field(() => CategoryStatus, { nullable: true })
	categoryStatus?: CategoryStatus;
}
