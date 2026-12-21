import { Field, Float, InputType, Int } from '@nestjs/graphql';
import {
	ArrayMaxSize,
	ArrayMinSize,
	IsIn,
	IsInt,
	IsNotEmpty,
	IsOptional,
	Length,
	Min,
	ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ObjectId } from 'mongoose';
import { ProductLabel, ProductStatus } from '../../enums/product.enum';
import { ProductOptionInput, ProductSpecInput } from './product.input';

@InputType()
export class ProductUpdate {
	@IsNotEmpty()
	@Field(() => String)
	_id: ObjectId;

	/** a seller can pause, re-activate or delete; BLOCK is only for the super admin **/
	@IsOptional()
	@IsIn([ProductStatus.ACTIVE, ProductStatus.PAUSE, ProductStatus.DELETE])
	@Field(() => ProductStatus, { nullable: true })
	productStatus?: ProductStatus;

	@IsOptional()
	@Length(3, 150)
	@Field(() => String, { nullable: true })
	productTitle?: string;

	@IsOptional()
	@Length(2, 40)
	@Field(() => String, { nullable: true })
	productSku?: string;

	@IsOptional()
	@Length(1, 40)
	@Field(() => String, { nullable: true })
	productBrand?: string;

	@IsOptional()
	@Field(() => String, { nullable: true })
	productCategoryId?: ObjectId;

	@IsOptional()
	@Min(0)
	@Field(() => Float, { nullable: true })
	productPrice?: number;

	/** send 0 to remove the sale price **/
	@IsOptional()
	@Min(0)
	@Field(() => Float, { nullable: true })
	productSalePrice?: number;

	@IsOptional()
	@IsInt()
	@Min(0)
	@Field(() => Int, { nullable: true })
	productStock?: number;

	@IsOptional()
	@ArrayMinSize(1)
	@ArrayMaxSize(10)
	@Field(() => [String], { nullable: true })
	productImages?: string[];

	@IsOptional()
	@Length(5, 5000)
	@Field(() => String, { nullable: true })
	productDesc?: string;

	@IsOptional()
	@ArrayMaxSize(30)
	@ValidateNested({ each: true })
	@Type(() => ProductSpecInput)
	@Field(() => [ProductSpecInput], { nullable: true })
	productSpecs?: ProductSpecInput[];

	@IsOptional()
	@ArrayMaxSize(30)
	@ValidateNested({ each: true })
	@Type(() => ProductOptionInput)
	@Field(() => [ProductOptionInput], { nullable: true })
	productOptions?: ProductOptionInput[];

	@IsOptional()
	@ArrayMaxSize(15)
	@Field(() => [String], { nullable: true })
	productTags?: string[];

	@IsOptional()
	@Field(() => ProductLabel, { nullable: true })
	productLabel?: ProductLabel;

	@IsOptional()
	@Field(() => Date, { nullable: true })
	productDealEndsAt?: Date;

	productSlug?: string;
	deletedAt?: Date;
}

@InputType()
export class ProductUpdateByAdmin {
	@IsNotEmpty()
	@Field(() => String)
	_id: ObjectId;

	@IsOptional()
	@Field(() => ProductStatus, { nullable: true })
	productStatus?: ProductStatus;

	@IsOptional()
	@Field(() => ProductLabel, { nullable: true })
	productLabel?: ProductLabel;

	@IsOptional()
	@Min(0)
	@Field(() => Int, { nullable: true })
	productRank?: number;

	deletedAt?: Date;
}
