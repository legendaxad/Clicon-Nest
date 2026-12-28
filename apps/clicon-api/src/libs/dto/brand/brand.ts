import { Field, Int, ObjectType } from '@nestjs/graphql';
import { ObjectId } from 'mongoose';
import { BrandStatus } from '../../enums/brand.enum';

@ObjectType()
export class Brand {
	/** null when products use this brand but nobody added a logo or text for it yet **/
	@Field(() => String, { nullable: true })
	_id?: ObjectId;

	@Field(() => String)
	brandName: string;

	@Field(() => BrandStatus)
	brandStatus: BrandStatus;

	@Field(() => String, { nullable: true })
	brandLogo?: string;

	@Field(() => String, { nullable: true })
	brandDesc?: string;

	@Field(() => Boolean)
	brandFeatured: boolean;

	@Field(() => Int)
	brandOrder: number;

	/** counted from the products on sale right now **/
	@Field(() => Int)
	brandProducts: number;
}
