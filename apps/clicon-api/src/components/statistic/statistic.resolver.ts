import { Args, Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { ObjectId } from 'mongoose';
import { StatisticService } from './statistic.service';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthMember } from '../auth/decorators/authMember.decorator';
import { MemberType } from '../../libs/enums/member.enum';
import { DashboardStats } from '../../libs/dto/statistic/statistic';
import { StatisticInput } from '../../libs/dto/statistic/statistic.input';

@Resolver()
export class StatisticResolver {
	constructor(private readonly statisticService: StatisticService) {}

	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Query(() => DashboardStats)
	public async getAdminDashboard(@Args('input') input: StatisticInput): Promise<DashboardStats> {
		console.log('Query: getAdminDashboard');
		return await this.statisticService.getAdminDashboard(input);
	}

	@Roles(MemberType.SELLER)
	@UseGuards(RolesGuard)
	@Query(() => DashboardStats)
	public async getSellerDashboard(
		@Args('input') input: StatisticInput,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<DashboardStats> {
		console.log('Query: getSellerDashboard');
		return await this.statisticService.getSellerDashboard(memberId, input);
	}
}
