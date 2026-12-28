import { Field, Float, InputType, Int } from '@nestjs/graphql';
import {
	ArrayMaxSize,
	ArrayMinSize,
	IsIn,
	IsInt,
	IsMongoId,
	IsNotEmpty,
	IsOptional,
	Length,
	Max,
	Min,
	ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ObjectId } from 'mongoose';
import { ProductLabel, ProductOptionGroup, ProductStatus } from '../../enums/product.enum';
import { Direction } from '../../enums/common.enum';
import { availableProductSorts } from '../../config';

@InputType()
export class ProductOptionInput {
	@IsNotEmpty()
	@Field(() => ProductOptionGroup)
	optionGroup: ProductOptionGroup;

	@IsNotEmpty()
	@Length(1, 40)
	@Field(() => String)
	optionValue: string;

	@IsOptional()
	@Length(4, 9)
	@Field(() => String, { nullable: true })
	optionHex?: string;

	@IsOptional()
	@Min(-100000)
	@Field(() => Float, { nullable: true })
	optionPriceDelta?: number;

	@IsOptional()
	@IsInt()
	@Min(0)
	@Field(() => Int, { nullable: true })
	optionStock?: number;
}

@InputType()
export class ProductSpecInput {
	@IsNotEmpty()
	@Length(1, 60)
	@Field(() => String)
	specName: string;

	@IsNotEmpty()
	@Length(1, 200)
	@Field(() => String)
	specValue: string;
}

@InputType()
export class ProductInput {
	@IsNotEmpty()
	@Length(3, 150)
	@Field(() => String)
	productTitle: string;

	@IsNotEmpty()
	@Length(2, 40)
	@Field(() => String)
	productSku: string;

	@IsNotEmpty()
	@Length(1, 40)
	@Field(() => String)
	productBrand: string;

	@IsNotEmpty()
	@Field(() => String)
	productCategoryId: ObjectId;

	@IsNotEmpty()
	@Min(0)
	@Field(() => Float)
	productPrice: number;

	@IsOptional()
	@Min(0)
	@Field(() => Float, { nullable: true })
	productSalePrice?: number;

	@IsNotEmpty()
	@IsInt()
	@Min(0)
	@Field(() => Int)
	productStock: number;

	@IsNotEmpty()
	@ArrayMinSize(1)
	@ArrayMaxSize(10)
	@Field(() => [String])
	productImages: string[];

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
	memberId?: ObjectId;
}

@InputType()
export class PricesRange {
	@Min(0)
	@Field(() => Float)
	start: number;

	@Min(0)
	@Field(() => Float)
	end: number;
}

@InputType()
export class PISearch {
	@IsOptional()
	@IsMongoId()
	@Field(() => String, { nullable: true })
	categoryId?: ObjectId;

	@IsOptional()
	@IsMongoId()
	@Field(() => String, { nullable: true })
	memberId?: ObjectId;

	/** exact products, used by the home page showcase **/
	@IsOptional()
	@ArrayMaxSize(20)
	@Field(() => [String], { nullable: true })
	skuList?: string[];

	@IsOptional()
	@ArrayMaxSize(50)
	@Field(() => [String], { nullable: true })
	brandList?: string[];

	@IsOptional()
	@Field(() => [String], { nullable: true })
	tagList?: string[];

	@IsOptional()
	@Field(() => [ProductLabel], { nullable: true })
	labelList?: ProductLabel[];

	@IsOptional()
	@ValidateNested()
	@Type(() => PricesRange)
	@Field(() => PricesRange, { nullable: true })
	pricesRange?: PricesRange;

	@IsOptional()
	@Min(1)
	@Max(5)
	@Field(() => Int, { nullable: true })
	minRating?: number;

	@IsOptional()
	@Field(() => Boolean, { nullable: true })
	onSale?: boolean;

	@IsOptional()
	@Field(() => Boolean, { nullable: true })
	inStock?: boolean;

	@IsOptional()
	@Length(1, 100)
	@Field(() => String, { nullable: true })
	text?: string;
}

@InputType()
export class ProductsInquiry {
	@IsNotEmpty()
	@Min(1)
	@Field(() => Int)
	page: number;

	@IsNotEmpty()
	@Min(1)
	@Max(100)
	@Field(() => Int)
	limit: number;

	@IsOptional()
	@IsIn(availableProductSorts)
	@Field(() => String, { nullable: true })
	sort?: string;

	@IsOptional()
	@Field(() => Direction, { nullable: true })
	direction?: Direction;

	@IsNotEmpty()
	@ValidateNested()
	@Type(() => PISearch)
	@Field(() => PISearch)
	search: PISearch;
}

@InputType()
export class RecommendInquiry {
	@IsNotEmpty()
	@Min(1)
	@Max(20)
	@Field(() => Int)
	limit: number;

	/** guests: the products this browser looked at last **/
	@IsOptional()
	@ArrayMaxSize(20)
	@IsMongoId({ each: true })
	@Field(() => [String], { nullable: true })
	viewedIds?: string[];
}

@InputType()
class SPISearch {
	@IsOptional()
	@Field(() => ProductStatus, { nullable: true })
	productStatus?: ProductStatus;

	@IsOptional()
	@Length(1, 100)
	@Field(() => String, { nullable: true })
	text?: string;

	@IsOptional()
	@Field(() => Boolean, { nullable: true })
	lowStock?: boolean;
}

@InputType()
export class SellerProductsInquiry {
	@IsNotEmpty()
	@Min(1)
	@Field(() => Int)
	page: number;

	@IsNotEmpty()
	@Min(1)
	@Max(100)
	@Field(() => Int)
	limit: number;

	@IsOptional()
	@IsIn(availableProductSorts)
	@Field(() => String, { nullable: true })
	sort?: string;

	@IsOptional()
	@Field(() => Direction, { nullable: true })
	direction?: Direction;

	@IsNotEmpty()
	@ValidateNested()
	@Type(() => SPISearch)
	@Field(() => SPISearch)
	search: SPISearch;
}

@InputType()
class ALPISearch {
	@IsOptional()
	@Field(() => ProductStatus, { nullable: true })
	productStatus?: ProductStatus;

	@IsOptional()
	@Field(() => String, { nullable: true })
	memberId?: ObjectId;

	@IsOptional()
	@Field(() => String, { nullable: true })
	categoryId?: ObjectId;

	@IsOptional()
	@Length(1, 100)
	@Field(() => String, { nullable: true })
	text?: string;
}

@InputType()
export class AllProductsInquiry {
	@IsNotEmpty()
	@Min(1)
	@Field(() => Int)
	page: number;

	@IsNotEmpty()
	@Min(1)
	@Max(100)
	@Field(() => Int)
	limit: number;

	@IsOptional()
	@IsIn(availableProductSorts)
	@Field(() => String, { nullable: true })
	sort?: string;

	@IsOptional()
	@Field(() => Direction, { nullable: true })
	direction?: Direction;

	@IsNotEmpty()
	@ValidateNested()
	@Type(() => ALPISearch)
	@Field(() => ALPISearch)
	search: ALPISearch;
}

@InputType()
export class OrdinaryInquiry {
	@IsNotEmpty()
	@Min(1)
	@Field(() => Int)
	page: number;

	@IsNotEmpty()
	@Min(1)
	@Max(100)
	@Field(() => Int)
	limit: number;
}
