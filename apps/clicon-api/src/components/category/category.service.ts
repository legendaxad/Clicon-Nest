import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId } from 'mongoose';
import { Category } from '../../libs/dto/category/category';
import { CategoriesInquiry, CategoryInput } from '../../libs/dto/category/category.input';
import { CategoryUpdate } from '../../libs/dto/category/category.update';
import { CategoryStatus } from '../../libs/enums/category.enum';
import { Direction, Message } from '../../libs/enums/common.enum';
import { StatisticModifier, T } from '../../libs/types/common';
import { makeSlug } from '../../libs/config';

@Injectable()
export class CategoryService {
	constructor(@InjectModel('Category') private readonly categoryModel: Model<Category>) {}

	public async getCategories(): Promise<Category[]> {
		return await this.categoryModel
			.find({ categoryStatus: CategoryStatus.ACTIVE })
			.sort({ categoryOrder: 1, categoryName: 1 })
			.lean()
			.exec();
	}

	public async getActiveCategory(categoryId: ObjectId): Promise<Category> {
		const result: Category = await this.categoryModel
			.findOne({ _id: categoryId, categoryStatus: CategoryStatus.ACTIVE })
			.lean()
			.exec();
		if (!result) throw new BadRequestException(Message.NO_CATEGORY);

		return result;
	}

	// ADMIN
	public async getAllCategoriesByAdmin(input: CategoriesInquiry): Promise<Category[]> {
		const match: T = { categoryStatus: input?.categoryStatus ?? { $ne: CategoryStatus.DELETE } };
		const sort: T = { [input?.sort ?? 'categoryOrder']: input?.direction ?? Direction.ASC };

		return await this.categoryModel.find(match).sort(sort).lean().exec();
	}

	public async createCategoryByAdmin(input: CategoryInput): Promise<Category> {
		input.categorySlug = makeSlug(input.categoryName);
		try {
			return await this.categoryModel.create(input);
		} catch (err) {
			console.log('Error, Service.model:', err instanceof Error ? err.message : err);
			throw new BadRequestException(Message.USED_CATEGORY_SLUG);
		}
	}

	public async updateCategoryByAdmin(input: CategoryUpdate): Promise<Category> {
		if (input.categoryName) input.categorySlug = makeSlug(input.categoryName);
		try {
			const result: Category = await this.categoryModel
				.findOneAndUpdate({ _id: input._id, categoryStatus: { $ne: CategoryStatus.DELETE } }, input, {
					returnDocument: 'after',
				})
				.exec();
			if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);

			return result;
		} catch (err) {
			if (err instanceof InternalServerErrorException) throw err;
			console.log('Error, Service.model:', err instanceof Error ? err.message : err);
			throw new BadRequestException(Message.USED_CATEGORY_SLUG);
		}
	}

	public async categoryStatsEditor(input: StatisticModifier): Promise<Category> {
		const { _id, targetKey, modifier } = input;
		return await this.categoryModel
			.findByIdAndUpdate(_id, { $inc: { [targetKey]: modifier } }, { returnDocument: 'after' })
			.exec();
	}
}
