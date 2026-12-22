import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId } from 'mongoose';
import moment from 'moment';
import { MemberService } from '../member/member.service';
import { LiveService } from '../live/live.service';
import { Member } from '../../libs/dto/member/member';
import {
	FollowerStats,
	Follower,
	Followers,
	Following,
	Followings,
	StoreFollowers,
} from '../../libs/dto/follow/follow';
import { FollowInquiry } from '../../libs/dto/follow/follow.input';
import { StatisticInput } from '../../libs/dto/statistic/statistic.input';
import { Direction, Message } from '../../libs/enums/common.enum';
import { MemberStatus, MemberType } from '../../libs/enums/member.enum';
import { ProductStatus } from '../../libs/enums/product.enum';
import { T } from '../../libs/types/common';
import { escapeRegex, followerPublicFields, memberPrivateFields, percentChange } from '../../libs/config';

/** how many newest products each followed store shows on the "Following" page **/
const FOLLOWING_PRODUCTS = 4;

@Injectable()
export class FollowService {
	constructor(
		@InjectModel('Follow') private readonly followModel: Model<Follower | Following>,
		@InjectModel('Member') private readonly memberModel: Model<Member>,
		private memberService: MemberService,
		private liveService: LiveService,
	) {}

	public async subscribe(followerId: ObjectId, followingId: ObjectId): Promise<StoreFollowers> {
		if (String(followerId) === String(followingId)) {
			throw new BadRequestException(Message.SELF_SUBSCRIPTION_DENIED);
		}

		// only approved, active stores can be followed
		const store = await this.memberModel
			.findOne({ _id: followingId, memberType: MemberType.SELLER, memberStatus: MemberStatus.ACTIVE })
			.select({ _id: 1 })
			.lean()
			.exec();
		if (!store) throw new BadRequestException(Message.ONLY_STORES_FOLLOWED);

		await this.registerSubscription(followerId, followingId);

		await this.memberService.memberStatsEditor({ _id: followerId, targetKey: 'memberFollowings', modifier: 1 });
		const updated = await this.memberService.memberStatsEditor({
			_id: followingId,
			targetKey: 'memberFollowers',
			modifier: 1,
		});

		return await this.publishFollowers(updated, [
			{ followerId: followerId, followingId: followingId, myFollowing: true },
		]);
	}

	public async unsubscribe(followerId: ObjectId, followingId: ObjectId): Promise<StoreFollowers> {
		const result = await this.followModel.findOneAndDelete({ followingId: followingId, followerId: followerId }).exec();
		if (!result) throw new BadRequestException(Message.NOT_FOLLOWING);

		await this.memberService.memberStatsEditor({ _id: followerId, targetKey: 'memberFollowings', modifier: -1 });
		const updated = await this.memberService.memberStatsEditor({
			_id: followingId,
			targetKey: 'memberFollowers',
			modifier: -1,
		});

		return await this.publishFollowers(updated, []);
	}

	/** buyer: the stores they follow, each with its newest products **/
	public async getMyFollowings(memberId: ObjectId, input: FollowInquiry): Promise<Followings> {
		const { page, limit } = input;
		const sort: T = { [input?.sort ?? 'createdAt']: input?.direction ?? Direction.DESC };
		const storeMatch: T = {};
		if (input.search?.text) {
			storeMatch['followingData.memberStoreName'] = new RegExp(escapeRegex(input.search.text), 'i');
		}

		const result = await this.followModel
			.aggregate([
				{ $match: { followerId: memberId } },
				{ $sort: sort },
				{
					$lookup: {
						from: 'members',
						localField: 'followingId',
						foreignField: '_id',
						pipeline: [{ $project: memberPrivateFields }],
						as: 'followingData',
					},
				},
				{ $unwind: '$followingData' },
				{ $match: storeMatch },
				{
					$facet: {
						list: [
							{ $skip: (page - 1) * limit },
							{ $limit: limit },
							{
								$lookup: {
									from: 'products',
									let: { storeId: '$followingId' },
									pipeline: [
										{
											$match: {
												$expr: { $eq: ['$memberId', '$$storeId'] },
												productStatus: ProductStatus.ACTIVE,
											},
										},
										{ $sort: { createdAt: -1 } },
										{ $limit: FOLLOWING_PRODUCTS },
									],
									as: 'followingProducts',
								},
							},
						],
						metaCounter: [{ $count: 'total' }],
					},
				},
			])
			.exec();
		if (!result.length) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		return result[0];
	}

	/** seller: buyers who follow the store, newest first **/
	public async getMyFollowers(memberId: ObjectId, input: FollowInquiry): Promise<Followers> {
		const { page, limit } = input;
		const sort: T = { [input?.sort ?? 'createdAt']: input?.direction ?? Direction.DESC };
		const followerMatch: T = {};
		if (input.search?.text) {
			followerMatch['followerData.memberFullName'] = new RegExp(escapeRegex(input.search.text), 'i');
		}

		const result = await this.followModel
			.aggregate([
				{ $match: { followingId: memberId } },
				{ $sort: sort },
				{
					$lookup: {
						from: 'members',
						localField: 'followerId',
						foreignField: '_id',
						pipeline: [{ $project: followerPublicFields }],
						as: 'followerData',
					},
				},
				{ $unwind: '$followerData' },
				{ $match: followerMatch },
				{
					$facet: {
						list: [{ $skip: (page - 1) * limit }, { $limit: limit }],
						metaCounter: [{ $count: 'total' }],
					},
				},
			])
			.exec();
		if (!result.length) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		return result[0];
	}

	/** seller: total followers, new ones in the period and one point per day **/
	public async getMyFollowerStats(memberId: ObjectId, input: StatisticInput): Promise<FollowerStats> {
		const days = input.days;
		const start = moment()
			.utc()
			.startOf('day')
			.subtract(days - 1, 'days')
			.toDate();
		const previousStart = moment(start).subtract(days, 'days').toDate();

		const [followers, newFollowers, previousFollowers, grouped] = await Promise.all([
			this.followModel.countDocuments({ followingId: memberId }).exec(),
			this.followModel.countDocuments({ followingId: memberId, createdAt: { $gte: start } }).exec(),
			this.followModel.countDocuments({ followingId: memberId, createdAt: { $gte: previousStart, $lt: start } }).exec(),
			this.followModel
				.aggregate([
					{ $match: { followingId: memberId, createdAt: { $gte: start } } },
					{ $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
				])
				.exec(),
		]);
		const byDate = new Map(grouped.map((ele: T) => [ele._id, ele.count]));

		return {
			days: days,
			followers: followers,
			newFollowers: newFollowers,
			followersChange: percentChange(newFollowers, previousFollowers),
			daily: Array.from({ length: days }, (_, index) => {
				const date = moment(start).utc().add(index, 'days').format('YYYY-MM-DD');
				return { date: date, count: byDate.get(date) ?? 0 };
			}),
		};
	}

	private async registerSubscription(followerId: ObjectId, followingId: ObjectId): Promise<Follower> {
		try {
			return await this.followModel.create({ followingId: followingId, followerId: followerId });
		} catch (err) {
			console.log('Error, Service.model:', err instanceof Error ? err.message : err);
			throw new BadRequestException(Message.ALREADY_FOLLOWING);
		}
	}

	private async publishFollowers(store: Member, meFollowed: StoreFollowers['meFollowed']): Promise<StoreFollowers> {
		const result: StoreFollowers = { _id: store._id, memberFollowers: Math.max(store.memberFollowers, 0) };
		await this.liveService.publishStoreFollowers(result);
		return { ...result, meFollowed: meFollowed };
	}
}
