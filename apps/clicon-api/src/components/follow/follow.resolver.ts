import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { ObjectId } from 'mongoose';
import { FollowService } from './follow.service';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthMember } from '../auth/decorators/authMember.decorator';
import { MemberType } from '../../libs/enums/member.enum';
import { Followers, FollowerStats, Followings, StoreFollowers } from '../../libs/dto/follow/follow';
import { FollowInquiry } from '../../libs/dto/follow/follow.input';
import { StatisticInput } from '../../libs/dto/statistic/statistic.input';
import { shapeIntoMongoObjectId } from '../../libs/config';

@Resolver()
export class FollowResolver {
	constructor(private readonly followService: FollowService) {}

	@UseGuards(AuthGuard)
	@Mutation(() => StoreFollowers)
	public async subscribe(@Args('input') input: string, @AuthMember('_id') memberId: ObjectId): Promise<StoreFollowers> {
		console.log('Mutation: subscribe');
		const followingId = shapeIntoMongoObjectId(input);
		return await this.followService.subscribe(memberId, followingId);
	}

	@UseGuards(AuthGuard)
	@Mutation(() => StoreFollowers)
	public async unsubscribe(
		@Args('input') input: string,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<StoreFollowers> {
		console.log('Mutation: unsubscribe');
		const followingId = shapeIntoMongoObjectId(input);
		return await this.followService.unsubscribe(memberId, followingId);
	}

	@UseGuards(AuthGuard)
	@Query(() => Followings)
	public async getMyFollowings(
		@Args('input') input: FollowInquiry,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Followings> {
		console.log('Query: getMyFollowings');
		return await this.followService.getMyFollowings(memberId, input);
	}

	// Authorization: SELLER
	@Roles(MemberType.SELLER)
	@UseGuards(RolesGuard)
	@Query(() => Followers)
	public async getMyFollowers(
		@Args('input') input: FollowInquiry,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Followers> {
		console.log('Query: getMyFollowers');
		return await this.followService.getMyFollowers(memberId, input);
	}

	@Roles(MemberType.SELLER)
	@UseGuards(RolesGuard)
	@Query(() => FollowerStats)
	public async getMyFollowerStats(
		@Args('input') input: StatisticInput,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<FollowerStats> {
		console.log('Query: getMyFollowerStats');
		return await this.followService.getMyFollowerStats(memberId, input);
	}
}
