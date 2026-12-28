import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId } from 'mongoose';
import { Review, Reviews } from '../../libs/dto/review/review';
import {
	AllReviewsInquiry,
	ReviewInput,
	ReviewsInquiry,
	SellerReviewsInquiry,
} from '../../libs/dto/review/review.input';
import { ReviewReplyInput, ReviewUpdate, ReviewUpdateByAdmin } from '../../libs/dto/review/review.update';
import { ReviewStatus } from '../../libs/enums/review.enum';
import { OrderStatus } from '../../libs/enums/order.enum';
import { ProductStatus } from '../../libs/enums/product.enum';
import { Direction, Message } from '../../libs/enums/common.enum';
import { lookupMember, lookupReviewProduct, lookupSeller, shapeIntoMongoObjectId } from '../../libs/config';
import { T } from '../../libs/types/common';
import { MemberService } from '../member/member.service';

@Injectable()
export class ReviewService {
	constructor(
		@InjectModel('Review') private readonly reviewModel: Model<Review>,
		@InjectModel('Order') private readonly orderModel: Model<T>,
		@InjectModel('Product') private readonly productModel: Model<T>,
		private memberService: MemberService,
	) {}

	/** only the buyer of a delivered order can rate the products in it **/
	public async createReview(input: ReviewInput): Promise<Review> {
		const orderId = shapeIntoMongoObjectId(input.orderId),
			productId = shapeIntoMongoObjectId(input.productId),
			memberId = shapeIntoMongoObjectId(input.memberId);

		const order = await this.orderModel
			.findOne({ _id: orderId, memberId: memberId, 'orderItems.productId': productId })
			.lean()
			.exec();
		if (!order) throw new InternalServerErrorException(Message.NO_DATA_FOUND);
		if (order.orderStatus !== OrderStatus.DELIVERED) throw new BadRequestException(Message.NOT_DELIVERED);

		try {
			const result: Review = await this.reviewModel.create({
				reviewRating: input.reviewRating,
				reviewContent: input.reviewContent.trim(),
				productId: productId,
				orderId: orderId,
				memberId: memberId,
				sellerId: order.sellerId,
			});
			await this.updateProductRating(productId);
			await this.memberService.memberStatsEditor({ _id: order.sellerId, targetKey: 'memberReviews', modifier: 1 });
			return result;
		} catch (err) {
			console.log('Error, Service.model:', err instanceof Error ? err.message : err);
			throw new BadRequestException(Message.USED_REVIEW);
		}
	}

	public async updateReview(memberId: ObjectId, input: ReviewUpdate): Promise<Review> {
		const { _id, ...rest } = input;
		if (rest.reviewContent) rest.reviewContent = rest.reviewContent.trim();
		const result: Review = await this.reviewModel
			.findOneAndUpdate(
				{ _id: shapeIntoMongoObjectId(_id), memberId: memberId, reviewStatus: ReviewStatus.ACTIVE },
				rest,
				{ returnDocument: 'after' },
			)
			.lean()
			.exec();
		if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);

		if (rest.reviewRating) await this.updateProductRating(result.productId);
		return result;
	}

	/** reviews on product detail (08) with the 5 to 1 star counts **/
	public async getProductReviews(input: ReviewsInquiry): Promise<Reviews> {
		const { page, limit, search } = input;
		const productId = shapeIntoMongoObjectId(search.productId);
		const base: T = { productId: productId, reviewStatus: ReviewStatus.ACTIVE };
		const match: T = { ...base };
		if (search.reviewRating) match.reviewRating = search.reviewRating;
		const sort: T = { [input.sort ?? 'createdAt']: input.direction ?? Direction.DESC, _id: -1 };

		const result = await this.reviewModel
			.aggregate([
				{ $match: match },
				{ $sort: sort },
				{
					$facet: {
						list: [{ $skip: (page - 1) * limit }, { $limit: limit }, lookupMember, { $unwind: '$memberData' }],
						metaCounter: [{ $count: 'total' }],
					},
				},
			])
			.exec();

		const counts: T[] = await this.reviewModel
			.aggregate([{ $match: base }, { $group: { _id: '$reviewRating', count: { $sum: 1 } } }])
			.exec();
		const total = counts.reduce((sum, ele) => sum + ele.count, 0);
		const sum = counts.reduce((acc, ele) => acc + ele._id * ele.count, 0);

		return {
			...result[0],
			averageRating: total ? Math.round((sum / total) * 10) / 10 : 0,
			ratingCounts: [5, 4, 3, 2, 1].map((rating) => ({
				rating: rating,
				count: counts.find((ele) => ele._id === rating)?.count ?? 0,
			})),
		};
	}

	/** home page: the newest reviews of products on sale, one per product, good and bad alike **/
	public async getLatestReviews(limit: number): Promise<Review[]> {
		return await this.reviewModel
			.aggregate([
				{ $match: { reviewStatus: ReviewStatus.ACTIVE, reviewContent: { $ne: '' } } },
				{ $sort: { createdAt: -1 } },
				{ $limit: 200 },
				{ $group: { _id: '$productId', review: { $first: '$$ROOT' } } },
				{ $replaceRoot: { newRoot: '$review' } },
				{ $sort: { createdAt: -1 } },
				{ $limit: 48 },
				lookupMember,
				{ $unwind: '$memberData' },
				lookupReviewProduct,
				{ $unwind: '$productData' },
				{ $match: { 'productData.productStatus': ProductStatus.ACTIVE } },
				{ $limit: Math.min(Math.max(limit, 1), 12) },
			])
			.exec();
	}

	/** the buyer's own reviews; with orderId it tells which items of that order are already rated **/
	public async getMyReviews(memberId: ObjectId, orderId?: string): Promise<Review[]> {
		const match: T = { memberId: memberId, reviewStatus: ReviewStatus.ACTIVE };
		if (orderId) match.orderId = shapeIntoMongoObjectId(orderId);
		return await this.reviewModel
			.aggregate([
				{ $match: match },
				{ $sort: { createdAt: -1 } },
				{ $limit: 100 },
				lookupReviewProduct,
				{ $unwind: '$productData' },
			])
			.exec();
	}

	public async getSellerReviews(sellerId: ObjectId, input: SellerReviewsInquiry): Promise<Reviews> {
		const { page, limit, notReplied } = input;
		const match: T = { sellerId: sellerId, reviewStatus: ReviewStatus.ACTIVE };
		if (notReplied) match.reviewReply = { $exists: false };

		const result = await this.reviewModel
			.aggregate([
				{ $match: match },
				{ $sort: { createdAt: -1 } },
				{
					$facet: {
						list: [
							{ $skip: (page - 1) * limit },
							{ $limit: limit },
							lookupMember,
							{ $unwind: '$memberData' },
							lookupReviewProduct,
							{ $unwind: '$productData' },
						],
						metaCounter: [{ $count: 'total' }],
					},
				},
			])
			.exec();
		return result[0];
	}

	public async replyReviewBySeller(sellerId: ObjectId, input: ReviewReplyInput): Promise<Review> {
		const result: Review = await this.reviewModel
			.findOneAndUpdate(
				{ _id: shapeIntoMongoObjectId(input._id), sellerId: sellerId, reviewStatus: ReviewStatus.ACTIVE },
				{ reviewReply: input.reviewReply.trim(), repliedAt: new Date() },
				{ returnDocument: 'after' },
			)
			.lean()
			.exec();
		if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);
		return result;
	}

	/** ADMIN **/

	public async getAllReviewsByAdmin(input: AllReviewsInquiry): Promise<Reviews> {
		const { reviewStatus, reviewRating } = input.search;
		const match: T = {};
		if (reviewStatus) match.reviewStatus = reviewStatus;
		if (reviewRating) match.reviewRating = reviewRating;

		const result = await this.reviewModel
			.aggregate([
				{ $match: match },
				{ $sort: { createdAt: -1 } },
				{
					$facet: {
						list: [
							{ $skip: (input.page - 1) * input.limit },
							{ $limit: input.limit },
							lookupMember,
							{ $unwind: '$memberData' },
							lookupReviewProduct,
							{ $unwind: '$productData' },
							lookupSeller,
							{ $unwind: '$sellerData' },
						],
						metaCounter: [{ $count: 'total' }],
					},
				},
			])
			.exec();
		return result[0];
	}

	/** hides (DELETE) or brings back a review, the product rating follows **/
	public async updateReviewByAdmin(input: ReviewUpdateByAdmin): Promise<Review> {
		const result: Review = await this.reviewModel
			.findOneAndUpdate(
				{ _id: shapeIntoMongoObjectId(input._id) },
				{ reviewStatus: input.reviewStatus },
				{ returnDocument: 'after' },
			)
			.lean()
			.exec();
		if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);

		await this.updateProductRating(result.productId as any);
		return result;
	}

	/** productRating is the real average of the active reviews, so it never drifts **/
	private async updateProductRating(productId: ObjectId): Promise<void> {
		const stats: T[] = await this.reviewModel
			.aggregate([
				{ $match: { productId: productId, reviewStatus: ReviewStatus.ACTIVE } },
				{ $group: { _id: null, total: { $sum: 1 }, average: { $avg: '$reviewRating' } } },
			])
			.exec();
		const total = stats[0]?.total ?? 0;
		const average = stats[0]?.average ?? 0;
		await this.productModel
			.updateOne({ _id: productId }, { productReviews: total, productRating: Math.round(average * 10) / 10 })
			.exec();
	}
}
