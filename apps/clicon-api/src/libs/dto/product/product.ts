import { Field, Float, Int, ObjectType } from '@nestjs/graphql';
import { ObjectId } from 'mongoose';
import { ProductLabel, ProductOptionGroup, ProductStatus } from '../../enums/product.enum';
import { Member, TotalCounter } from '../member/member';
import { Category } from '../category/category';
import { MeLiked } from '../like/like';

@ObjectType()
export class ProductOption {
	@Field(() => ProductOptionGroup)
	optionGroup: ProductOptionGroup;

	@Field(() => String)
	optionValue: string;

	@Field(() => String, { nullable: true })
	optionHex?: string;

	@Field(() => Float)
	optionPriceDelta: number;

	@Field(() => Int)
	optionStock: number;
}

@ObjectType()
export class ProductSpec {
	@Field(() => String)
	specName: string;

	@Field(() => String)
	specValue: string;
}

@ObjectType()
export class Product {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => ProductStatus)
	productStatus: ProductStatus;

	@Field(() => String)
	productTitle: string;

	@Field(() => String)
	productSlug: string;

	@Field(() => String)
	productSku: string;

	@Field(() => String)
	productBrand: string;

	@Field(() => String)
	productCategoryId: ObjectId;

	@Field(() => Float)
	productPrice: number;

	@Field(() => Float, { nullable: true })
	productSalePrice?: number;

	@Field(() => Int)
	productStock: number;

	@Field(() => [String])
	productImages: string[];

	@Field(() => String, { nullable: true })
	productDesc?: string;

	@Field(() => [ProductSpec])
	productSpecs: ProductSpec[];

	@Field(() => [ProductOption])
	productOptions: ProductOption[];

	@Field(() => [String])
	productTags: string[];

	@Field(() => ProductLabel, { nullable: true })
	productLabel?: ProductLabel;

	@Field(() => Date, { nullable: true })
	productDealEndsAt?: Date;

	@Field(() => Int)
	productViews: number;

	@Field(() => Int)
	productLikes: number;

	@Field(() => Int)
	productSold: number;

	@Field(() => Int)
	productReviews: number;

	@Field(() => Float)
	productRating: number;

	@Field(() => Int)
	productRank: number;

	@Field(() => String)
	memberId: ObjectId;

	@Field(() => Date, { nullable: true })
	deletedAt?: Date;

	@Field(() => Date)
	createdAt: Date;

	@Field(() => Date)
	updatedAt: Date;

	// from aggregation

	@Field(() => Member, { nullable: true })
	memberData?: Member;

	@Field(() => Category, { nullable: true })
	categoryData?: Category;

	@Field(() => [MeLiked], { nullable: true })
	meLiked?: MeLiked[];
}

@ObjectType()
export class Products {
	@Field(() => [Product])
	list: Product[];

	@Field(() => [TotalCounter], { nullable: true })
	metaCounter: TotalCounter[];
}

@ObjectType()
export class SearchSuggestion {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => String)
	productTitle: string;

	@Field(() => String)
	productBrand: string;

	@Field(() => String, { nullable: true })
	productImage?: string;

	@Field(() => Float)
	productPrice: number;

	@Field(() => Float, { nullable: true })
	productSalePrice?: number;
}

@ObjectType()
export class CurrencyRate {
	@Field(() => String)
	currencyCode: string;

	@Field(() => String)
	currencySymbol: string;

	@Field(() => Float)
	currencyRate: number;
}
