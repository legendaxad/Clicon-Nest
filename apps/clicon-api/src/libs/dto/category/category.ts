import { Field, Int, ObjectType } from '@nestjs/graphql';
import { ObjectId } from 'mongoose';
import { CategoryStatus } from '../../enums/category.enum';

@ObjectType()
export class Category {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => String)
	categoryName: string;

	@Field(() => String)
	categorySlug: string;

	@Field(() => CategoryStatus)
	categoryStatus: CategoryStatus;

	@Field(() => String)
	categoryImage: string;

	@Field(() => String, { nullable: true })
	categoryDesc?: string;

	@Field(() => String, { nullable: true })
	categoryParentId?: ObjectId;

	@Field(() => Int)
	categoryOrder: number;

	@Field(() => Int)
	categoryProducts: number;

	@Field(() => Date)
	createdAt: Date;

	@Field(() => Date)
	updatedAt: Date;
}
