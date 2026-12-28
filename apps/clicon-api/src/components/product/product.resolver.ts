import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { ObjectId } from 'mongoose';
import { ProductService } from './product.service';
import {
	CurrencyRate,
	Product,
	ProductFacets,
	Products,
	RecommendedProducts,
	SearchSuggestion,
} from '../../libs/dto/product/product';
import {
	AllProductsInquiry,
	OrdinaryInquiry,
	PISearch,
	ProductInput,
	ProductsInquiry,
	RecommendInquiry,
	SellerProductsInquiry,
} from '../../libs/dto/product/product.input';
import { ProductUpdate, ProductUpdateByAdmin } from '../../libs/dto/product/product.update';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AuthGuard } from '../auth/guards/auth.guard';
import { WithoutGuard } from '../auth/guards/without.guard';
import { AuthMember } from '../auth/decorators/authMember.decorator';
import { MemberType } from '../../libs/enums/member.enum';
import { shapeIntoMongoObjectId } from '../../libs/config';

@Resolver()
export class ProductResolver {
	constructor(private readonly productService: ProductService) {}

	@Roles(MemberType.SELLER)
	@UseGuards(RolesGuard)
	@Mutation(() => Product)
	public async createProduct(
		@Args('input') input: ProductInput,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Product> {
		console.log('Mutation: createProduct');
		input.memberId = memberId;
		input.productCategoryId = shapeIntoMongoObjectId(input.productCategoryId);

		return await this.productService.createProduct(input);
	}

	@UseGuards(WithoutGuard)
	@Query(() => Product)
	public async getProduct(@Args('productId') input: string, @AuthMember('_id') memberId: ObjectId): Promise<Product> {
		console.log('Query: getProduct');
		const productId = shapeIntoMongoObjectId(input);

		return await this.productService.getProduct(memberId, productId);
	}

	@UseGuards(WithoutGuard)
	@Query(() => Products)
	public async getProducts(
		@Args('input') input: ProductsInquiry,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Products> {
		console.log('Query: getProducts');
		return await this.productService.getProducts(memberId, input);
	}

	@UseGuards(WithoutGuard)
	@Query(() => [Product])
	public async getProductsByIds(
		@Args('productIds', { type: () => [String] }) input: string[],
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Product[]> {
		console.log('Query: getProductsByIds');
		return await this.productService.getProductsByIds(memberId, input);
	}

	@Query(() => ProductFacets)
	public async getProductFacets(@Args('input') input: PISearch): Promise<ProductFacets> {
		console.log('Query: getProductFacets');
		return await this.productService.getProductFacets(input);
	}

	@UseGuards(WithoutGuard)
	@Query(() => RecommendedProducts)
	public async getRecommendedProducts(
		@Args('input') input: RecommendInquiry,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<RecommendedProducts> {
		console.log('Query: getRecommendedProducts');
		return await this.productService.getRecommendedProducts(memberId, input);
	}

	@UseGuards(WithoutGuard)
	@Query(() => [Product])
	public async getBoughtTogether(
		@Args('productId') input: string,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Product[]> {
		console.log('Query: getBoughtTogether');
		const productId = shapeIntoMongoObjectId(input);

		return await this.productService.getBoughtTogether(memberId, productId);
	}

	@Query(() => [SearchSuggestion])
	public async getSearchSuggestions(@Args('text') text: string): Promise<SearchSuggestion[]> {
		console.log('Query: getSearchSuggestions');
		return await this.productService.getSearchSuggestions(text.slice(0, 100));
	}

	@Query(() => [CurrencyRate])
	public getCurrencyRates(): CurrencyRate[] {
		console.log('Query: getCurrencyRates');
		return this.productService.getCurrencyRates();
	}

	@UseGuards(AuthGuard)
	@Mutation(() => Product)
	public async likeTargetProduct(
		@Args('productId') input: string,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Product> {
		console.log('Mutation: likeTargetProduct');
		const likeRefId = shapeIntoMongoObjectId(input);

		return await this.productService.likeTargetProduct(memberId, likeRefId);
	}

	@UseGuards(AuthGuard)
	@Query(() => Products)
	public async getFavorites(
		@Args('input') input: OrdinaryInquiry,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Products> {
		console.log('Query: getFavorites');
		return await this.productService.getFavorites(memberId, input);
	}

	@UseGuards(AuthGuard)
	@Query(() => Products)
	public async getVisited(
		@Args('input') input: OrdinaryInquiry,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Products> {
		console.log('Query: getVisited');
		return await this.productService.getVisited(memberId, input);
	}

	// SELLER
	@Roles(MemberType.SELLER)
	@UseGuards(RolesGuard)
	@Query(() => Product)
	public async getSellerProduct(
		@Args('productId') input: string,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Product> {
		console.log('Query: getSellerProduct');
		const productId = shapeIntoMongoObjectId(input);

		return await this.productService.getSellerProduct(memberId, productId);
	}

	@Roles(MemberType.SELLER)
	@UseGuards(RolesGuard)
	@Query(() => Products)
	public async getSellerProducts(
		@Args('input') input: SellerProductsInquiry,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Products> {
		console.log('Query: getSellerProducts');
		return await this.productService.getSellerProducts(memberId, input);
	}

	@Roles(MemberType.SELLER)
	@UseGuards(RolesGuard)
	@Mutation(() => Product)
	public async updateProduct(
		@Args('input') input: ProductUpdate,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Product> {
		console.log('Mutation: updateProduct');
		input._id = shapeIntoMongoObjectId(input._id);
		if (input.productCategoryId) input.productCategoryId = shapeIntoMongoObjectId(input.productCategoryId);

		return await this.productService.updateProduct(memberId, input);
	}

	// ADMIN
	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Query(() => Products)
	public async getAllProductsByAdmin(@Args('input') input: AllProductsInquiry): Promise<Products> {
		console.log('Query: getAllProductsByAdmin');
		return await this.productService.getAllProductsByAdmin(input);
	}

	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Mutation(() => Product)
	public async updateProductByAdmin(@Args('input') input: ProductUpdateByAdmin): Promise<Product> {
		console.log('Mutation: updateProductByAdmin');
		input._id = shapeIntoMongoObjectId(input._id);

		return await this.productService.updateProductByAdmin(input);
	}

	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Mutation(() => Product)
	public async removeProductByAdmin(@Args('productId') input: string): Promise<Product> {
		console.log('Mutation: removeProductByAdmin');
		const productId = shapeIntoMongoObjectId(input);

		return await this.productService.removeProductByAdmin(productId);
	}
}
