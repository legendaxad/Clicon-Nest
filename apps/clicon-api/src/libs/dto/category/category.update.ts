import { Field, InputType, Int } from '@nestjs/graphql';
import { IsNotEmpty, IsOptional, Length, Min } from 'class-validator';
import { ObjectId } from 'mongoose';
import { CategoryStatus } from '../../enums/category.enum';

@InputType()
export class CategoryUpdate {
	@IsNotEmpty()
	@Field(() => String)
	_id: ObjectId;

	@IsOptional()
	@Length(2, 60)
	@Field(() => String, { nullable: true })
	categoryName?: string;

	@IsOptional()
	@Field(() => CategoryStatus, { nullable: true })
	categoryStatus?: CategoryStatus;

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
