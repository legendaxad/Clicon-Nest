import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId, PipelineStage } from 'mongoose';
import moment from 'moment';
import { v4 as uuidv4 } from 'uuid';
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
import { AlertService } from '../alert/alert.service';
import { hiddenPaymentStatuses, OrderStatus } from '../../libs/enums/order.enum';
import { LikeInput } from '../../libs/dto/like/like.input';

@Injectable()
export class ProductService {
	constructor(
		@InjectModel('Product') private readonly productModel: Model<Product>,
		@InjectModel('Order') private readonly orderModel: Model<T>,
		private memberService: MemberService,
		private categoryService: CategoryService,
		private viewService: ViewService,
		private likeService: LikeService,
		private liveService: LiveService,
		private alertService: AlertService,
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
		const sort: T = { [input?.sort ?? 'createdAt']: input?.direction ?? Direction.DESC, _id: -1 };
		const conditions = Object.values(this.shapeConditions(input.search));
		const match: T = conditions.length ? { $and: conditions } : {};

		const result = await this.productModel
			.aggregate([
				{ $match: { productStatus: ProductStatus.ACTIVE } },
				{ $addFields: { productFinalPrice: { $ifNull: ['$productSalePrice', '$productPrice'] } } },
				{ $match: match },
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

	/** every group is counted without its own filter, so choosing one brand still shows the other brands **/
	public async getProductFacets(search: PISearch): Promise<ProductFacets> {
		const conditions = this.shapeConditions(search);
		const others = (...names: string[]): PipelineStage.Match => {
			const list = Object.keys(conditions)
				.filter((ele) => !names.includes(ele))
				.map((ele) => conditions[ele]);
			return { $match: list.length ? { $and: list } : {} };
		};
		const countBy = (field: string): PipelineStage.FacetPipelineStage[] => [
			{ $group: { _id: field, count: { $sum: 1 } } },
			{ $sort: { count: -1, _id: 1 } },
			{ $limit: 60 },
			{ $project: { _id: 0, key: '$_id', count: 1 } },
		];
		const ratings = [4, 3, 2, 1];

		const result: T[] = await this.productModel
			.aggregate([
				{ $match: { productStatus: ProductStatus.ACTIVE } },
				{ $addFields: { productFinalPrice: { $ifNull: ['$productSalePrice', '$productPrice'] } } },
				...this.activeSellerStages(),
				{
					$facet: {
						categories: [
							others('category'),
							{ $group: { _id: '$productCategoryId', count: { $sum: 1 } } },
							{ $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'category' } },
							{ $unwind: '$category' },
							{ $sort: { 'category.categoryOrder': 1 } },
							{ $project: { _id: 0, key: { $toString: '$_id' }, name: '$category.categoryName', count: 1 } },
						],
						brands: [others('brand'), ...countBy('$productBrand')],
						tags: [others('tag'), { $unwind: '$productTags' }, ...countBy('$productTags')],
						ratings: [
							others('rating'),
							{
								$group: {
									_id: null,
									...Object.fromEntries(
										ratings.map((ele) => [`r${ele}`, { $sum: { $cond: [{ $gte: ['$productRating', ele] }, 1, 0] } }]),
									),
								},
							},
						],
						prices: [
							others('price'),
							{ $group: { _id: null, min: { $min: '$productFinalPrice' }, max: { $max: '$productFinalPrice' } } },
						],
						inStock: [others('stock'), { $match: { productStock: { $gt: 0 } } }, { $count: 'total' }],
						onSale: [others('sale'), { $match: { productSalePrice: { $ne: null } } }, { $count: 'total' }],
					},
				},
			])
			.exec();
		const facets = result[0];

		return {
			categories: facets.categories,
			brands: facets.brands,
			tags: facets.tags,
			ratings: ratings.map((ele) => ({ key: String(ele), count: facets.ratings[0]?.[`r${ele}`] ?? 0 })),
			minPrice: facets.prices[0]?.min ?? 0,
			maxPrice: facets.prices[0]?.max ?? 0,
			inStock: facets.inStock[0]?.total ?? 0,
			onSale: facets.onSale[0]?.total ?? 0,
		};
	}

	/** products of the categories and brands this visitor looked at, liked or bought **/
	public async getRecommendedProducts(
		memberId: ObjectId | null,
		input: RecommendInquiry,
	): Promise<RecommendedProducts> {
		const seen: T[] = memberId
			? await this.getMemberInterests(memberId)
			: (input.viewedIds ?? []).map((id) => ({ productId: id, weight: 1 }));

		const weights = new Map<string, number>();
		seen.forEach((ele) => {
			const id = String(ele.productId);
			weights.set(id, (weights.get(id) ?? 0) + ele.weight);
		});
		const seenIds = [...weights.keys()].map((id) => shapeIntoMongoObjectId(id));
		const known: Product[] = seenIds.length
			? await this.productModel
					.find({ _id: { $in: seenIds } }, 'productCategoryId productBrand')
					.lean()
					.exec()
			: [];

		const scores = (field: 'productCategoryId' | 'productBrand') => {
			const map = new Map<string, { key: any; score: number }>();
			known.forEach((ele) => {
				const key = String(ele[field]);
				const score = (map.get(key)?.score ?? 0) + weights.get(String(ele._id));
				map.set(key, { key: ele[field], score });
			});
			return [...map.values()].sort((a, b) => b.score - a.score).slice(0, 6);
		};
		const branches = (field: 'productCategoryId' | 'productBrand', factor: number) => {
			const list = scores(field).map((ele) => ({
				case: { $eq: [`$${field}`, ele.key] },
				then: ele.score * factor,
			}));
			return list.length ? { $switch: { branches: list, default: 0 } } : 0;
		};

		const list: Product[] = await this.productModel
			.aggregate([
				{ $match: { productStatus: ProductStatus.ACTIVE, productStock: { $gt: 0 }, _id: { $nin: seenIds } } },
				...this.activeSellerStages(),
				{ $addFields: { interest: { $add: [branches('productCategoryId', 2), branches('productBrand', 1)] } } },
				{ $sort: { interest: -1, productRank: -1, _id: -1 } },
				{ $limit: input.limit },
				...this.cardStages(memberId),
			])
			.exec();
		return { list, personal: known.length > 0 };
	}

	private async getMemberInterests(memberId: ObjectId): Promise<T[]> {
		const [views, likes, orders] = await Promise.all([
			this.viewService.getRecentRefIds(memberId, ViewGroup.PRODUCT, 30),
			this.likeService.getRecentRefIds(memberId, LikeGroup.PRODUCT, 30),
			this.orderModel
				.find({ memberId: memberId, orderStatus: { $ne: OrderStatus.CANCELLED } }, 'orderItems.productId')
				.sort({ createdAt: -1 })
				.limit(20)
				.lean()
				.exec(),
		]);
		return [
			...views.map((id) => ({ productId: id, weight: 1 })),
			...likes.map((id) => ({ productId: id, weight: 2 })),
			...orders.flatMap((order) => order.orderItems.map((ele: T) => ({ productId: ele.productId, weight: 2 }))),
		];
	}

	/** what other buyers really had in the same checkout; empty when nobody did **/
	public async getBoughtTogether(memberId: ObjectId, productId: ObjectId): Promise<Product[]> {
		const counted: T = {
			orderStatus: { $ne: OrderStatus.CANCELLED },
			paymentStatus: { $nin: hiddenPaymentStatuses },
		};
		const groupCodes = await this.orderModel
			.distinct('orderGroupCode', { ...counted, 'orderItems.productId': productId })
			.exec();
		if (!groupCodes.length) return [];

		return await this.orderModel
			.aggregate([
				{ $match: { ...counted, orderGroupCode: { $in: groupCodes } } },
				{ $unwind: '$orderItems' },
				{ $match: { 'orderItems.productId': { $ne: productId } } },
				{ $group: { _id: '$orderItems.productId', times: { $sum: 1 } } },
				{ $sort: { times: -1, _id: 1 } },
				{ $limit: 12 },
				{ $lookup: { from: 'products', localField: '_id', foreignField: '_id', as: 'product' } },
				{ $unwind: '$product' },
				{ $replaceRoot: { newRoot: '$product' } },
				{ $match: { productStatus: ProductStatus.ACTIVE, productStock: { $gt: 0 } } },
				...this.activeSellerStages(),
				{ $limit: 3 },
				...this.cardStages(memberId),
			])
			.exec();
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
		if (input.productStock !== undefined || input.productPrice !== undefined || input.productSalePrice !== undefined) {
			await this.alertService.checkProducts([result._id]);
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

	/** what a product card needs besides the product itself **/
	private cardStages(memberId: ObjectId | null): any[] {
		return [
			lookupAuthMemberLiked(memberId),
			lookupMember,
			{ $unwind: '$memberData' },
			lookupCategory,
			{ $unwind: { path: '$categoryData', preserveNullAndEmptyArrays: true } },
		];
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

	/** one condition per filter group, so the filter counts can leave their own group out **/
	private shapeConditions(search: PISearch): T {
		const {
			categoryId,
			memberId,
			brandList,
			tagList,
			labelList,
			pricesRange,
			minRating,
			onSale,
			inStock,
			text,
			skuList,
		} = search;
		const conditions: T = {};

		if (categoryId) conditions.category = { productCategoryId: shapeIntoMongoObjectId(categoryId) };
		if (memberId) conditions.member = { memberId: shapeIntoMongoObjectId(memberId) };
		if (skuList?.length) conditions.sku = { productSku: { $in: skuList } };
		if (brandList?.length) conditions.brand = { productBrand: { $in: brandList } };
		if (tagList?.length) conditions.tag = { productTags: { $in: tagList } };
		if (labelList?.length) conditions.label = { productLabel: { $in: labelList } };
		if (minRating) conditions.rating = { productRating: { $gte: minRating } };
		if (onSale) conditions.sale = { productSalePrice: { $ne: null } };
		if (inStock) conditions.stock = { productStock: { $gt: 0 } };
		if (pricesRange) conditions.price = { productFinalPrice: { $gte: pricesRange.start, $lte: pricesRange.end } };
		if (text?.trim()) conditions.text = { $and: this.shapeTextMatch(text) };
		return conditions;
	}

	/** "samsung phones" finds every product that has both words somewhere, "phones" also finds "phone" **/
	private shapeTextMatch(text: string): T[] {
		const words = text.trim().split(/\s+/).slice(0, 8);
		return words.map((word) => {
			const root = word.length > 3 && /[^s]s$/i.test(word) ? word.slice(0, -1) : word;
			const regex = new RegExp(escapeRegex(root), 'i');
			return { $or: [{ productTitle: regex }, { productBrand: regex }, { productTags: regex }] };
		});
	}
}
