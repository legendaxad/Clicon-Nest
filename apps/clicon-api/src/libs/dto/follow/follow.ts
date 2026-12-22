import { Field, Float, Int, ObjectType } from '@nestjs/graphql';
import { ObjectId } from 'mongoose';
import { Member, TotalCounter } from '../member/member';
import { Product } from '../product/product';

@ObjectType()
export class MeFollowed {
	@Field(() => String)
	followingId: ObjectId;

	@Field(() => String)
	followerId: ObjectId;

	@Field(() => Boolean)
	myFollowing: boolean;
}

@ObjectType()
export class Follower {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => String)
	followingId: ObjectId;

	@Field(() => String)
	followerId: ObjectId;

	@Field(() => Date)
	createdAt: Date;

	@Field(() => Date)
	updatedAt: Date;

	/** from aggregation **/

	@Field(() => Member, { nullable: true })
	followerData?: Member;
}

@ObjectType()
export class Following {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => String)
	followingId: ObjectId;

	@Field(() => String)
	followerId: ObjectId;

	@Field(() => Date)
	createdAt: Date;

	@Field(() => Date)
	updatedAt: Date;

	/** from aggregation **/

	@Field(() => Member, { nullable: true })
	followingData?: Member;

	@Field(() => [Product], { nullable: true })
	followingProducts?: Product[];
}

@ObjectType()
export class Followings {
	@Field(() => [Following])
	list: Following[];

	@Field(() => [TotalCounter], { nullable: true })
	metaCounter: TotalCounter[];
}

@ObjectType()
export class Followers {
	@Field(() => [Follower])
	list: Follower[];

	@Field(() => [TotalCounter], { nullable: true })
	metaCounter: TotalCounter[];
}

/** answer of subscribe / unsubscribe: the store with its new follower count **/
@ObjectType()
export class StoreFollowers {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => Int)
	memberFollowers: number;

	@Field(() => [MeFollowed], { nullable: true })
	meFollowed?: MeFollowed[];
}

@ObjectType()
export class FollowerDay {
	@Field(() => String)
	date: string;

	@Field(() => Int)
	count: number;
}

/** seller panel: how the followers number grows **/
@ObjectType()
export class FollowerStats {
	@Field(() => Int)
	days: number;

	@Field(() => Int)
	followers: number;

	@Field(() => Int)
	newFollowers: number;

	@Field(() => Float, { nullable: true })
	followersChange?: number;

	@Field(() => [FollowerDay])
	daily: FollowerDay[];
}
