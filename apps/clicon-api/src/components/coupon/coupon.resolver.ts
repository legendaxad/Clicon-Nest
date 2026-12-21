import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { ObjectId } from 'mongoose';
import { CouponService } from './coupon.service';
import { Coupon, Coupons } from '../../libs/dto/coupon/coupon';
import { CouponInput, CouponsInquiry, CouponUpdate } from '../../libs/dto/coupon/coupon.input';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AuthMember } from '../auth/decorators/authMember.decorator';
import { MemberType } from '../../libs/enums/member.enum';
import { shapeIntoMongoObjectId } from '../../libs/config';

@Resolver()
export class CouponResolver {
	constructor(private readonly couponService: CouponService) {}

	/** ADMIN **/

	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Mutation(() => Coupon)
	public async createCouponByAdmin(
		@Args('input') input: CouponInput,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Coupon> {
		console.log('Mutation: createCouponByAdmin');
		input.memberId = memberId;
		return await this.couponService.createCouponByAdmin(input);
	}

	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Mutation(() => Coupon)
	public async updateCouponByAdmin(@Args('input') input: CouponUpdate): Promise<Coupon> {
		console.log('Mutation: updateCouponByAdmin');
		input._id = shapeIntoMongoObjectId(input._id);
		return await this.couponService.updateCouponByAdmin(input);
	}

	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Query(() => Coupons)
	public async getAllCouponsByAdmin(@Args('input') input: CouponsInquiry): Promise<Coupons> {
		console.log('Query: getAllCouponsByAdmin');
		return await this.couponService.getAllCouponsByAdmin(input);
	}
}
