import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId, PipelineStage } from 'mongoose';
import moment from 'moment';
import { v4 as uuidv4 } from 'uuid';
import { CurrencyRate, Product, Products, SearchSuggestion } from '../../libs/dto/product/product';
import {
	AllProductsInquiry,
	OrdinaryInquiry,
	ProductInput,
	ProductsInquiry,
	SellerProductsInquiry,
} from '../../libs/dto/product/product.input';
import { ProductUpdate, ProductUpdateByAdmin } from '../../libs/dto/product/product.update';
import { Direction, Message } from '../../libs/enums/common.enum';
import { ProductStatus } from '../../libs/enums/product.enum';
import { MemberStatus } from '../../libs/enums/member.enum';
import { ViewGroup } from '../../libs/enums/view.enum';
import { LikeGroup } from '../../libs/enums/like.enum';
import { StatisticModifier, T } from '../../libs/types/common';
import {
	currencyRates,
	escapeRegex,
	lookupAuthMemberLiked,
	lookupCategory,
	lookupMember,
	makeSlug,
	shapeIntoMongoObjectId,
} from '../../libs/config';
import { MemberService } from '../member/member.service';
import { CategoryService } from '../category/category.service';
import { ViewService } from '../view/view.service';
import { LikeService } from '../like/like.service';
import { LiveService } from '../live/live.service';
import { LikeInput } from '../../libs/dto/like/like.input';

@Injectable()
export class ProductService {
	constructor(
		@InjectModel('Product') private readonly productModel: Model<Product>,
		private memberService: MemberService,
		private categoryService: CategoryService,
		private viewService: ViewService,
		private likeService: LikeService,
		private liveService: LiveService,
	) {}

	public async createProduct(input: ProductInput): Promise<Product> {
		// token can be older than the approval, so check the seller in the database
		const seller = await this.memberService.getMyProfile(input.memberId);
		if (seller.memberStatus !== MemberStatus.ACTIVE) throw new BadRequestException(Message.SELLER_NOT_APPROVED);

		await this.categoryService.getActiveCategory(input.productCategoryId);
		this.checkSalePrice(input.productPrice, input.productSalePrice);
		if (!input.productSalePrice) input.productSalePrice = null;
		input.productSlug = `${makeSlug(input.productTitle)}-${uuidv4().slice(0, 6)}`;

		try {
			const result = await this.productModel.create(input);
			await this.memberService.memberStatsEditor({
				_id: result.memberId,
				targetKey: 'memberProducts',
				modifier: 1,
			});
			await this.categoryService.categoryStatsEditor({
				_id: result.productCategoryId,
				targetKey: 'categoryProducts',
				modifier: 1,
			});

			return result;
		} catch (err) {
			console.log('Error, Service.model:', err instanceof Error ? err.message : err);
			throw new BadRequestException(Message.USED_PRODUCT_SKU);
		}
	}

	public async getProduct(memberId: ObjectId, productId: ObjectId): Promise<Product> {
		const match: T = { _id: productId, productStatus: ProductStatus.ACTIVE };
		const data: T[] = await this.productModel.aggregate([{ $match: match }, lookupMember, lookupCategory]).exec();
		const targetProduct: T = data[0];
		if (!targetProduct || targetProduct.memberData?.[0]?.memberStatus !== MemberStatus.ACTIVE) {
			throw new InternalServerErrorException(Message.NO_DATA_FOUND);
		}
		targetProduct.memberData = targetProduct.memberData[0];
		targetProduct.categoryData = targetProduct.categoryData?.[0] ?? null;

		if (memberId) {
			const viewInput = { memberId: memberId, viewRefId: productId, viewGroup: ViewGroup.PRODUCT };
			const newView = await this.viewService.recordView(viewInput);
			if (newView) {
				await this.productStatsEditor({ _id: productId, targetKey: 'productViews', modifier: 1 });
				targetProduct.productViews++;
			}

			const likeInput = { memberId: memberId, likeRefId: productId, likeGroup: LikeGroup.PRODUCT };
			targetProduct.meLiked = await this.likeService.checkLikeExistence(likeInput);
		}

		return targetProduct as Product;
	}

	public async getProducts(memberId: ObjectId, input: ProductsInquiry): Promise<Products> {
		const match: T = { productStatus: ProductStatus.ACTIVE };
		const priceMatch: T = {};
		const sort: T = { [input?.sort ?? 'createdAt']: input?.direction ?? Direction.DESC, _id: -1 };

		this.shapeMatchQuery(match, priceMatch, input);
		console.log('match:', match, priceMatch);

		const result = await this.productModel
			.aggregate([
				{ $match: match },
				{ $addFields: { productFinalPrice: { $ifNull: ['$productSalePrice', '$productPrice'] } } },
				{ $match: priceMatch },
				...this.activeSellerStages(),
				{ $sort: sort },
				{
					$facet: {
						list: [
							{ $skip: (input.page - 1) * input.limit },
							{ $limit: input.limit },
							lookupAuthMemberLiked(memberId),
							lookupMember,
							{ $unwind: '$memberData' },
							lookupCategory,
							{ $unwind: { path: '$categoryData', preserveNullAndEmptyArrays: true } },
						],
						metaCounter: [{ $count: 'total' }],
					},
				},
			])
			.exec();
		if (!result.length) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		return result[0];
	}

	public async getProductsByIds(memberId: ObjectId, input: string[]): Promise<Product[]> {
		const ids = input.slice(0, 20).map((id) => shapeIntoMongoObjectId(id));
		const list: Product[] = await this.productModel
			.aggregate([
				{ $match: { _id: { $in: ids }, productStatus: ProductStatus.ACTIVE } },
				lookupAuthMemberLiked(memberId),
				lookupMember,
				{ $unwind: '$memberData' },
				lookupCategory,
				{ $unwind: { path: '$categoryData', preserveNullAndEmptyArrays: true } },
			])
			.exec();

		// keep the order the client sent (compare table, recently viewed)
		return ids.map((id) => list.find((ele) => String(ele._id) === String(id))).filter((ele) => !!ele);
	}

	public async getSearchSuggestions(text: string): Promise<SearchSuggestion[]> {
		const limit = 8;
		const project: T = {
			productTitle: 1,
			productBrand: 1,
			productPrice: 1,
			productSalePrice: 1,
			productImage: { $arrayElemAt: ['$productImages', 0] },
		};
		const word = text.trim();
		if (!word) return [];

		// whole words through the text index first, then fill up with prefix matches while the user types
		const result: SearchSuggestion[] = await this.productModel
			.aggregate([
				{ $match: { $text: { $search: word }, productStatus: ProductStatus.ACTIVE } },
				{ $sort: { score: { $meta: 'textScore' }, productSold: -1 } },
				{ $limit: limit },
				{ $project: project },
			])
			.exec();

		if (result.length < limit) {
			const regex = new RegExp(`\\b${escapeRegex(word)}`, 'i');
			const more: SearchSuggestion[] = await this.productModel
				.aggregate([
					{
						$match: {
							_id: { $nin: result.map((ele) => ele._id) },
							productStatus: ProductStatus.ACTIVE,
							$or: [{ productTitle: regex }, { productBrand: regex }, { productTags: regex }],
						},
					},
					{ $sort: { productSold: -1 } },
					{ $limit: limit - result.length },
					{ $project: project },
				])
				.exec();
			result.push(...more);
		}

		return result;
	}

	public getCurrencyRates(): CurrencyRate[] {
		return currencyRates;
	}

	public async likeTargetProduct(memberId: ObjectId, likeRefId: ObjectId): Promise<Product> {
		const target: Product = await this.productModel
			.findOne({ _id: likeRefId, productStatus: ProductStatus.ACTIVE })
			.exec();
		if (!target) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		const input: LikeInput = { memberId: memberId, likeRefId: likeRefId, likeGroup: LikeGroup.PRODUCT };
		const modifier: number = await this.likeService.toggleLike(input);
		const result = await this.productStatsEditor({ _id: likeRefId, targetKey: 'productLikes', modifier: modifier });
		if (!result) throw new InternalServerErrorException(Message.SOMETHING_WENT_WRONG);

		const product: Product = result.toObject();
		product.meLiked = modifier > 0 ? [{ memberId: memberId, likeRefId: likeRefId, myFavorite: true }] : [];
		return product;
	}

	public async getFavorites(memberId: ObjectId, input: OrdinaryInquiry): Promise<Products> {
		return await this.likeService.getFavoriteProducts(memberId, input);
	}

	public async getVisited(memberId: ObjectId, input: OrdinaryInquiry): Promise<Products> {
		return await this.viewService.getVisitedProducts(memberId, input);
	}

	// SELLER
	public async getSellerProduct(memberId: ObjectId, productId: ObjectId): Promise<Product> {
		const result: Product = await this.productModel
			.findOne({ _id: productId, memberId: memberId, productStatus: { $ne: ProductStatus.DELETE } })
			.lean()
			.exec();
		if (!result) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		return result;
	}

	public async getSellerProducts(memberId: ObjectId, input: SellerProductsInquiry): Promise<Products> {
		const { productStatus, text, lowStock } = input.search;
		if (productStatus === ProductStatus.DELETE) throw new BadRequestException(Message.NOT_ALLOWED_REQUEST);

		const match: T = {
			memberId: memberId,
			productStatus: productStatus ?? { $ne: ProductStatus.DELETE },
		};
		if (text) {
			const regex = new RegExp(escapeRegex(text), 'i');
			match.$or = [{ productTitle: regex }, { productSku: regex }, { productBrand: regex }];
		}
		if (lowStock) match.productStock = { $lte: 5 };
		const sort: T = { [input?.sort ?? 'createdAt']: input?.direction ?? Direction.DESC, _id: -1 };

		const result = await this.productModel
			.aggregate([
				{ $match: match },
				{ $addFields: { productFinalPrice: { $ifNull: ['$productSalePrice', '$productPrice'] } } },
				{ $sort: sort },
				{
					$facet: {
						list: [
							{ $skip: (input.page - 1) * input.limit },
							{ $limit: input.limit },
							lookupCategory,
							{ $unwind: { path: '$categoryData', preserveNullAndEmptyArrays: true } },
						],
						metaCounter: [{ $count: 'total' }],
					},
				},
			])
			.exec();
		if (!result.length) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		return result[0];
	}

	public async updateProduct(memberId: ObjectId, input: ProductUpdate): Promise<Product> {
		const target: Product = await this.getSellerProduct(memberId, input._id);
		const { productStatus } = input;

		if (input.productCategoryId) await this.categoryService.getActiveCategory(input.productCategoryId);
		if (input.productTitle) input.productSlug = `${makeSlug(input.productTitle)}-${uuidv4().slice(0, 6)}`;
		if (input.productSalePrice !== undefined || input.productPrice !== undefined) {
			const price = input.productPrice ?? target.productPrice;
			const salePrice = input.productSalePrice !== undefined ? input.productSalePrice : target.productSalePrice;
			this.checkSalePrice(price, salePrice);
			if (input.productSalePrice === 0) input.productSalePrice = null;
		}
		if (productStatus === ProductStatus.DELETE) input.deletedAt = moment().toDate();

		let result: Product;
		try {
			result = await this.productModel
				.findOneAndUpdate({ _id: input._id, memberId: memberId }, input, { returnDocument: 'after' })
				.exec();
		} catch (err) {
			console.log('Error, Service.model:', err instanceof Error ? err.message : err);
			throw new BadRequestException(Message.USED_PRODUCT_SKU);
		}
		if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);

		if (input.deletedAt) await this.productCountersEditor(target, -1);
		else if (input.productCategoryId && String(input.productCategoryId) !== String(target.productCategoryId)) {
			await this.categoryService.categoryStatsEditor({
				_id: target.productCategoryId,
				targetKey: 'categoryProducts',
				modifier: -1,
			});
			await this.categoryService.categoryStatsEditor({
				_id: input.productCategoryId,
				targetKey: 'categoryProducts',
				modifier: 1,
			});
		}

		// shoppers looking at this product see the new stock right away
		if (input.productStock !== undefined || input.productOptions) {
			await this.liveService.publishStock({
				_id: result._id,
				productStock: result.productStock,
				productSold: result.productSold,
				productOptions: result.productOptions,
			});
		}

		return result;
	}

	// ADMIN
	public async getAllProductsByAdmin(input: AllProductsInquiry): Promise<Products> {
		const { productStatus, memberId, categoryId, text } = input.search;
		const match: T = {};
		const sort: T = { [input?.sort ?? 'createdAt']: input?.direction ?? Direction.DESC, _id: -1 };

		if (productStatus) match.productStatus = productStatus;
		if (memberId) match.memberId = shapeIntoMongoObjectId(memberId);
		if (categoryId) match.productCategoryId = shapeIntoMongoObjectId(categoryId);
		if (text) {
			const regex = new RegExp(escapeRegex(text), 'i');
			match.$or = [{ productTitle: regex }, { productSku: regex }, { productBrand: regex }];
		}

		const result = await this.productModel
			.aggregate([
				{ $match: match },
				{ $addFields: { productFinalPrice: { $ifNull: ['$productSalePrice', '$productPrice'] } } },
				{ $sort: sort },
				{
					$facet: {
						list: [
							{ $skip: (input.page - 1) * input.limit },
							{ $limit: input.limit },
							lookupMember,
							{ $unwind: '$memberData' },
							lookupCategory,
							{ $unwind: { path: '$categoryData', preserveNullAndEmptyArrays: true } },
						],
						metaCounter: [{ $count: 'total' }],
					},
				},
			])
			.exec();
		if (!result.length) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		return result[0];
	}

	public async updateProductByAdmin(input: ProductUpdateByAdmin): Promise<Product> {
		const target: Product = await this.productModel.findById(input._id).lean().exec();
		if (!target || target.productStatus === ProductStatus.DELETE) {
			throw new InternalServerErrorException(Message.NO_DATA_FOUND);
		}
		if (input.productStatus === ProductStatus.DELETE) input.deletedAt = moment().toDate();

		const result: Product = await this.productModel
			.findByIdAndUpdate(input._id, input, { returnDocument: 'after' })
			.exec();
		if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);

		if (input.deletedAt) await this.productCountersEditor(target, -1);
		return result;
	}

	public async removeProductByAdmin(productId: ObjectId): Promise<Product> {
		const search: T = { _id: productId, productStatus: ProductStatus.DELETE };
		const result: Product = await this.productModel.findOneAndDelete(search).exec();
		if (!result) throw new InternalServerErrorException(Message.REMOVE_FAILED);

		return result;
	}

	public async productStatsEditor(input: StatisticModifier) {
		const { _id, targetKey, modifier } = input;
		return await this.productModel
			.findByIdAndUpdate(_id, { $inc: { [targetKey]: modifier } }, { returnDocument: 'after' })
			.exec();
	}

	private async productCountersEditor(product: Product, modifier: number): Promise<void> {
		await this.memberService.memberStatsEditor({
			_id: product.memberId,
			targetKey: 'memberProducts',
			modifier: modifier,
		});
		await this.categoryService.categoryStatsEditor({
			_id: product.productCategoryId,
			targetKey: 'categoryProducts',
			modifier: modifier,
		});
	}

	private checkSalePrice(price: number, salePrice?: number): void {
		if (salePrice && salePrice >= price) throw new BadRequestException(Message.SALE_PRICE_TOO_HIGH);
	}

	/** hides products of sellers that are blocked or not approved anymore **/
	private activeSellerStages(): PipelineStage[] {
		return [
			{
				$lookup: {
					from: 'members',
					localField: 'memberId',
					foreignField: '_id',
					pipeline: [{ $project: { memberStatus: 1 } }],
					as: 'sellerStatus',
				},
			},
			{ $match: { 'sellerStatus.memberStatus': MemberStatus.ACTIVE } },
			{ $project: { sellerStatus: 0 } },
		];
	}

	private shapeMatchQuery(match: T, priceMatch: T, input: ProductsInquiry): void {
		const { categoryId, memberId, brandList, tagList, labelList, pricesRange, minRating, onSale, inStock, text } =
			input.search;

		if (categoryId) match.productCategoryId = shapeIntoMongoObjectId(categoryId);
		if (memberId) match.memberId = shapeIntoMongoObjectId(memberId);
		if (brandList?.length) match.productBrand = { $in: brandList };
		if (tagList?.length) match.productTags = { $in: tagList };
		if (labelList?.length) match.productLabel = { $in: labelList };
		if (minRating) match.productRating = { $gte: minRating };
		if (onSale) match.productSalePrice = { $ne: null };
		if (inStock) match.productStock = { $gt: 0 };
		if (text) {
			const regex = new RegExp(escapeRegex(text), 'i');
			match.$or = [{ productTitle: regex }, { productBrand: regex }, { productTags: regex }];
		}

		if (pricesRange) priceMatch.productFinalPrice = { $gte: pricesRange.start, $lte: pricesRange.end };
	}
}
