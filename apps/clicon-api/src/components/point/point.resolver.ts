import { Args, Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { ObjectId } from 'mongoose';
import { PointService } from './point.service';
import { MyPoints } from '../../libs/dto/point/point';
import { OrdinaryInquiry } from '../../libs/dto/product/product.input';
import { AuthGuard } from '../auth/guards/auth.guard';
import { AuthMember } from '../auth/decorators/authMember.decorator';

@Resolver()
export class PointResolver {
	constructor(private readonly pointService: PointService) {}

	@UseGuards(AuthGuard)
	@Query(() => MyPoints)
	public async getMyPoints(
		@Args('input') input: OrdinaryInquiry,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<MyPoints> {
		console.log('Query: getMyPoints');
		return await this.pointService.getMyPoints(memberId, input);
	}
}
