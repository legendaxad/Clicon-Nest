import { Field, Int, ObjectType } from '@nestjs/graphql';
import { ObjectId } from 'mongoose';
import { ProductOption } from '../product/product';

/** "Kevin L. from Seoul just bought ..." toast in the store, made from real orders **/
@ObjectType()
export class LiveActivity {
	@Field(() => String)
	productId: ObjectId;

	@Field(() => String)
	productTitle: string;

	@Field(() => String, { nullable: true })
	productImage?: string;

	@Field(() => String)
	buyerName: string;

	@Field(() => String)
	buyerCity: string;

	@Field(() => Date)
	createdAt: Date;
}

@ObjectType()
export class ProductStock {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => Int)
	productStock: number;

	@Field(() => Int)
	productSold: number;

	@Field(() => [ProductOption])
	productOptions: ProductOption[];
}
