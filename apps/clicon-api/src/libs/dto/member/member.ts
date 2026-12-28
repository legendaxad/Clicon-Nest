import { Field, Int, ObjectType } from '@nestjs/graphql';
import { ObjectId } from 'mongoose';
import { CardBrand, MemberAuthType, MemberStatus, MemberType } from '../../enums/member.enum';
import { OrderAddress } from '../order/order';
import { MeFollowed } from '../follow/follow';

@ObjectType()
export class MemberCard {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => CardBrand)
	cardBrand: CardBrand;

	@Field(() => String)
	cardLast4: string;

	@Field(() => String)
	cardName: string;

	@Field(() => String)
	cardExpiry: string;

	@Field(() => Date, { nullable: true })
	createdAt?: Date;
}

@ObjectType()
export class Member {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => MemberType)
	memberType: MemberType;

	@Field(() => MemberStatus)
	memberStatus: MemberStatus;

	@Field(() => MemberAuthType)
	memberAuthType: MemberAuthType;

	/** null when the member is shown to others as a follower **/
	@Field(() => String, { nullable: true })
	memberEmail: string;

	memberPassword?: string;

	@Field(() => String)
	memberFullName: string;

	@Field(() => String, { nullable: true })
	memberPhone?: string;

	@Field(() => String)
	memberImage: string;

	@Field(() => String, { nullable: true })
	memberDesc?: string;

	@Field(() => Boolean)
	memberVerified: boolean;

	@Field(() => String, { nullable: true })
	memberStoreName?: string;

	@Field(() => String, { nullable: true })
	memberStoreLogo?: string;

	@Field(() => String, { nullable: true })
	memberStoreDesc?: string;

	@Field(() => Int)
	memberProducts: number;

	@Field(() => Int)
	memberSales: number;

	@Field(() => Int)
	memberOrders: number;

	@Field(() => Int)
	memberReviews: number;

	@Field(() => Int)
	memberLikes: number;

	@Field(() => Int)
	memberViews: number;

	@Field(() => Int)
	memberFollowers: number;

	@Field(() => Int)
	memberFollowings: number;

	/** private: loyalty points **/
	@Field(() => Int, { nullable: true })
	memberPoints?: number;

	paymentCustomerId?: string;
	passwordChangedAt?: Date;

	/** private: only returned to the member themself (getMyProfile, updates) **/
	@Field(() => OrderAddress, { nullable: true })
	memberBillingAddress?: OrderAddress;

	@Field(() => OrderAddress, { nullable: true })
	memberShippingAddress?: OrderAddress;

	@Field(() => [MemberCard], { nullable: true })
	memberCards?: MemberCard[];

	@Field(() => Date, { nullable: true })
	approvedAt?: Date;

	@Field(() => Date, { nullable: true })
	deletedAt?: Date;

	@Field(() => Date, { nullable: true })
	createdAt: Date;

	@Field(() => Date, { nullable: true })
	updatedAt: Date;

	@Field(() => String, { nullable: true })
	accessToken?: string;

	/** from aggregation **/

	@Field(() => [MeFollowed], { nullable: true })
	meFollowed?: MeFollowed[];
}

@ObjectType()
export class TotalCounter {
	@Field(() => Int, { nullable: true })
	total!: number;
}

@ObjectType()
export class Members {
	@Field(() => [Member])
	list!: Member[];

	@Field(() => [TotalCounter], { nullable: true })
	metaCounter!: TotalCounter[];
}
