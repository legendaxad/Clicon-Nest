import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId } from 'mongoose';
import { Brand } from '../../libs/dto/brand/brand';
import { BrandInput, BrandUpdate } from '../../libs/dto/brand/brand.input';
import { BrandStatus } from '../../libs/enums/brand.enum';
import { ProductStatus } from '../../libs/enums/product.enum';
import { Message } from '../../libs/enums/common.enum';
import { T } from '../../libs/types/common';

@Injectable()
export class BrandService {
	constructor(
		@InjectModel('Brand') private readonly brandModel: Model<Brand>,
		@InjectModel('Product') private readonly productModel: Model<T>,
	) {}

	/** only brands that have products to buy, featured ones first **/
	public async getBrands(): Promise<Brand[]> {
		const list = await this.mergeBrands();
		return list.filter((ele) => ele.brandStatus === BrandStatus.ACTIVE && ele.brandProducts > 0);
	}

	/** ADMIN **/

	public async getAllBrandsByAdmin(): Promise<Brand[]> {
		return await this.mergeBrands();
	}

	public async createBrandByAdmin(input: BrandInput): Promise<Brand> {
		input.brandName = input.brandName.trim();
		try {
			const result = await this.brandModel.create(input);
			return await this.getBrandById(result._id);
		} catch (err) {
			console.log('Error, Service.createBrandByAdmin:', err instanceof Error ? err.message : err);
			throw new BadRequestException(Message.USED_BRAND_NAME);
		}
	}

	/** a new name is also written to the products, because they keep the brand as text **/
	public async updateBrandByAdmin(input: BrandUpdate): Promise<Brand> {
		const { _id, ...update } = input;
		const target = await this.brandModel.findById(_id).lean().exec();
		if (!target) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		if (update.brandName) update.brandName = update.brandName.trim();
		try {
			await this.brandModel.updateOne({ _id: _id }, update).exec();
		} catch (err) {
			console.log('Error, Service.updateBrandByAdmin:', err instanceof Error ? err.message : err);
			throw new BadRequestException(Message.USED_BRAND_NAME);
		}
		if (update.brandName && update.brandName !== target.brandName) {
			await this.productModel.updateMany({ productBrand: target.brandName }, { productBrand: update.brandName }).exec();
		}
		return await this.getBrandById(_id);
	}

	/** removes the logo and text only; products keep their brand name **/
	public async removeBrandByAdmin(brandId: ObjectId): Promise<Brand> {
		const target = await this.getBrandById(brandId);
		await this.brandModel.deleteOne({ _id: brandId }).exec();
		return target;
	}

	private async getBrandById(brandId: ObjectId): Promise<Brand> {
		const result = (await this.mergeBrands()).find((ele) => String(ele._id) === String(brandId));
		if (!result) throw new InternalServerErrorException(Message.NO_DATA_FOUND);
		return result;
	}

	private async mergeBrands(): Promise<Brand[]> {
		const [saved, counted] = await Promise.all([
			this.brandModel.find().lean().exec(),
			this.productModel
				.aggregate([
					{ $match: { productStatus: ProductStatus.ACTIVE } },
					{ $group: { _id: '$productBrand', count: { $sum: 1 } } },
				])
				.exec(),
		]);
		const counts = new Map<string, number>(counted.map((ele: T) => [ele._id, ele.count]));
		const list: Brand[] = saved.map((ele) => ({ ...ele, brandProducts: counts.get(ele.brandName) ?? 0 }) as Brand);
		for (const [brandName, brandProducts] of counts) {
			if (list.some((ele) => ele.brandName === brandName)) continue;
			list.push({
				brandName,
				brandProducts,
				brandStatus: BrandStatus.ACTIVE,
				brandLogo: '',
				brandFeatured: false,
				brandOrder: 0,
			});
		}
		return list.sort(
			(a, b) =>
				Number(b.brandFeatured) - Number(a.brandFeatured) ||
				a.brandOrder - b.brandOrder ||
				b.brandProducts - a.brandProducts ||
				a.brandName.localeCompare(b.brandName),
		);
	}
}
