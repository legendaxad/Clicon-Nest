import { Field, InputType, Int } from '@nestjs/graphql';
import { IsMongoId, IsNotEmpty, IsOptional, Length, Min } from 'class-validator';
import { ObjectId } from 'mongoose';
import { BrandStatus } from '../../enums/brand.enum';

@InputType()
export class BrandInput {
	@IsNotEmpty()
	@Length(1, 40)
	@Field(() => String)
	brandName: string;

	@IsOptional()
	@Field(() => String, { nullable: true })
	brandLogo?: string;

	@IsOptional()
	@Length(0, 300)
	@Field(() => String, { nullable: true })
	brandDesc?: string;

	@IsOptional()
	@Field(() => Boolean, { nullable: true })
	brandFeatured?: boolean;

	@IsOptional()
	@Min(0)
	@Field(() => Int, { nullable: true })
	brandOrder?: number;
}

@InputType()
export class BrandUpdate {
	@IsNotEmpty()
	@IsMongoId()
	@Field(() => String)
	_id: ObjectId;

	@IsOptional()
	@Length(1, 40)
	@Field(() => String, { nullable: true })
	brandName?: string;

	@IsOptional()
	@Field(() => BrandStatus, { nullable: true })
	brandStatus?: BrandStatus;

	@IsOptional()
	@Field(() => String, { nullable: true })
	brandLogo?: string;

	@IsOptional()
	@Length(0, 300)
	@Field(() => String, { nullable: true })
	brandDesc?: string;

	@IsOptional()
	@Field(() => Boolean, { nullable: true })
	brandFeatured?: boolean;

	@IsOptional()
	@Min(0)
	@Field(() => Int, { nullable: true })
	brandOrder?: number;
}
