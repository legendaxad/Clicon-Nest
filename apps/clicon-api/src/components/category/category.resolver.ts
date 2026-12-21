import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { CategoryService } from './category.service';
import { Category } from '../../libs/dto/category/category';
import { CategoriesInquiry, CategoryInput } from '../../libs/dto/category/category.input';
import { CategoryUpdate } from '../../libs/dto/category/category.update';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { MemberType } from '../../libs/enums/member.enum';
import { shapeIntoMongoObjectId } from '../../libs/config';

@Resolver()
export class CategoryResolver {
	constructor(private readonly categoryService: CategoryService) {}

	@Query(() => [Category])
	public async getCategories(): Promise<Category[]> {
		console.log('Query: getCategories');
		return await this.categoryService.getCategories();
	}

	// ADMIN
	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Query(() => [Category])
	public async getAllCategoriesByAdmin(@Args('input') input: CategoriesInquiry): Promise<Category[]> {
		console.log('Query: getAllCategoriesByAdmin');
		return await this.categoryService.getAllCategoriesByAdmin(input);
	}

	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Mutation(() => Category)
	public async createCategoryByAdmin(@Args('input') input: CategoryInput): Promise<Category> {
		console.log('Mutation: createCategoryByAdmin');
		if (input.categoryParentId) input.categoryParentId = shapeIntoMongoObjectId(input.categoryParentId);

		return await this.categoryService.createCategoryByAdmin(input);
	}

	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Mutation(() => Category)
	public async updateCategoryByAdmin(@Args('input') input: CategoryUpdate): Promise<Category> {
		console.log('Mutation: updateCategoryByAdmin');
		input._id = shapeIntoMongoObjectId(input._id);
		if (input.categoryParentId) input.categoryParentId = shapeIntoMongoObjectId(input.categoryParentId);

		return await this.categoryService.updateCategoryByAdmin(input);
	}
}
