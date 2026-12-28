import { Args, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { ObjectId } from 'mongoose';
import { ReviewService } from './review.service';
import { Review, Reviews } from '../../libs/dto/review/review';
import {
	AllReviewsInquiry,
	ReviewInput,
	ReviewsInquiry,
	SellerReviewsInquiry,
} from '../../libs/dto/review/review.input';
import { ReviewReplyInput, ReviewUpdate, ReviewUpdateByAdmin } from '../../libs/dto/review/review.update';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthMember } from '../auth/decorators/authMember.decorator';
import { MemberType } from '../../libs/enums/member.enum';
import { shapeIntoMongoObjectId } from '../../libs/config';

@Resolver()
export class ReviewResolver {
	constructor(private readonly reviewService: ReviewService) {}

	// PUBLIC
	@Query(() => Reviews)
	public async getProductReviews(@Args('input') input: ReviewsInquiry): Promise<Reviews> {
		console.log('Query: getProductReviews');
		return await this.reviewService.getProductReviews(input);
	}

	@Query(() => [Review])
	public async getLatestReviews(@Args('limit', { type: () => Int }) limit: number): Promise<Review[]> {
		console.log('Query: getLatestReviews');
		return await this.reviewService.getLatestReviews(limit);
	}

	// AUTHENTICATED
	@UseGuards(AuthGuard)
	@Mutation(() => Review)
	public async createReview(@Args('input') input: ReviewInput, @AuthMember('_id') memberId: ObjectId): Promise<Review> {
		console.log('Mutation: createReview');
		input.memberId = memberId;
		return await this.reviewService.createReview(input);
	}

	@UseGuards(AuthGuard)
	@Mutation(() => Review)
	public async updateReview(
		@Args('input') input: ReviewUpdate,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Review> {
		console.log('Mutation: updateReview');
		return await this.reviewService.updateReview(shapeIntoMongoObjectId(memberId), input);
	}

	@UseGuards(AuthGuard)
	@Query(() => [Review])
	public async getMyReviews(
		@Args('orderId', { nullable: true }) orderId: string,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Review[]> {
		console.log('Query: getMyReviews');
		return await this.reviewService.getMyReviews(shapeIntoMongoObjectId(memberId), orderId);
	}

	// SELLER
	@Roles(MemberType.SELLER)
	@UseGuards(RolesGuard)
	@Query(() => Reviews)
	public async getSellerReviews(
		@Args('input') input: SellerReviewsInquiry,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Reviews> {
		console.log('Query: getSellerReviews');
		return await this.reviewService.getSellerReviews(shapeIntoMongoObjectId(memberId), input);
	}

	@Roles(MemberType.SELLER)
	@UseGuards(RolesGuard)
	@Mutation(() => Review)
	public async replyReviewBySeller(
		@Args('input') input: ReviewReplyInput,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Review> {
		console.log('Mutation: replyReviewBySeller');
		return await this.reviewService.replyReviewBySeller(shapeIntoMongoObjectId(memberId), input);
	}

	// ADMIN
	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Query(() => Reviews)
	public async getAllReviewsByAdmin(@Args('input') input: AllReviewsInquiry): Promise<Reviews> {
		console.log('Query: getAllReviewsByAdmin');
		return await this.reviewService.getAllReviewsByAdmin(input);
	}

	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Mutation(() => Review)
	public async updateReviewByAdmin(@Args('input') input: ReviewUpdateByAdmin): Promise<Review> {
		console.log('Mutation: updateReviewByAdmin');
		return await this.reviewService.updateReviewByAdmin(input);
	}
}
