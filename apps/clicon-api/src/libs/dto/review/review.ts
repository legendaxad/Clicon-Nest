import { Field, Float, Int, ObjectType } from '@nestjs/graphql';
import { ObjectId } from 'mongoose';
import { ReviewStatus } from '../../enums/review.enum';
import { Member, TotalCounter } from '../member/member';
import { Product } from '../product/product';

@ObjectType()
export class Review {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => ReviewStatus)
	reviewStatus: ReviewStatus;

	@Field(() => Int)
	reviewRating: number;

	@Field(() => String)
	reviewContent: string;

	@Field(() => String, { nullable: true })
	reviewReply?: string;

	@Field(() => Date, { nullable: true })
	repliedAt?: Date;

	@Field(() => String)
	productId: ObjectId;

	@Field(() => String)
	orderId: ObjectId;

	@Field(() => String)
	memberId: ObjectId;

	@Field(() => String)
	sellerId: ObjectId;

	@Field(() => Date)
	createdAt: Date;

	@Field(() => Date)
	updatedAt: Date;

	/** from aggregation **/

	@Field(() => Member, { nullable: true })
	memberData?: Member;

	@Field(() => Product, { nullable: true })
	productData?: Product;

	@Field(() => Member, { nullable: true })
	sellerData?: Member;
}

/** how many 5, 4, 3, 2 and 1 star ratings a product has **/
@ObjectType()
export class RatingCount {
	@Field(() => Int)
	rating: number;

	@Field(() => Int)
	count: number;
}

@ObjectType()
export class Reviews {
	@Field(() => [Review])
	list: Review[];

	@Field(() => [TotalCounter], { nullable: true })
	metaCounter: TotalCounter[];

	@Field(() => Float, { nullable: true })
	averageRating?: number;

	@Field(() => [RatingCount], { nullable: true })
	ratingCounts?: RatingCount[];
}
