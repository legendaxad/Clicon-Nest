import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { BrandService } from './brand.service';
import { Brand } from '../../libs/dto/brand/brand';
import { BrandInput, BrandUpdate } from '../../libs/dto/brand/brand.input';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { MemberType } from '../../libs/enums/member.enum';
import { shapeIntoMongoObjectId } from '../../libs/config';

@Resolver()
export class BrandResolver {
	constructor(private readonly brandService: BrandService) {}

	@Query(() => [Brand])
	public async getBrands(): Promise<Brand[]> {
		console.log('Query: getBrands');
		return await this.brandService.getBrands();
	}

	// ADMIN
	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Query(() => [Brand])
	public async getAllBrandsByAdmin(): Promise<Brand[]> {
		console.log('Query: getAllBrandsByAdmin');
		return await this.brandService.getAllBrandsByAdmin();
	}

	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Mutation(() => Brand)
	public async createBrandByAdmin(@Args('input') input: BrandInput): Promise<Brand> {
		console.log('Mutation: createBrandByAdmin');
		return await this.brandService.createBrandByAdmin(input);
	}

	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Mutation(() => Brand)
	public async updateBrandByAdmin(@Args('input') input: BrandUpdate): Promise<Brand> {
		console.log('Mutation: updateBrandByAdmin');
		input._id = shapeIntoMongoObjectId(input._id);
		return await this.brandService.updateBrandByAdmin(input);
	}

	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Mutation(() => Brand)
	public async removeBrandByAdmin(@Args('brandId') input: string): Promise<Brand> {
		console.log('Mutation: removeBrandByAdmin');
		const brandId = shapeIntoMongoObjectId(input);
		return await this.brandService.removeBrandByAdmin(brandId);
	}
}
