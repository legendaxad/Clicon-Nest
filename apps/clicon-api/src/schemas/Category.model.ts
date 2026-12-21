import { Schema } from 'mongoose';
import { CategoryStatus } from '../libs/enums/category.enum';

const CategorySchema = new Schema(
	{
		categoryName: {
			type: String,
			required: true,
		},

		categorySlug: {
			type: String,
			required: true,
			unique: true,
			lowercase: true,
		},

		categoryStatus: {
			type: String,
			enum: CategoryStatus,
			default: CategoryStatus.ACTIVE,
		},

		categoryImage: {
			type: String,
			default: '',
		},

		categoryDesc: {
			type: String,
		},

		categoryParentId: {
			type: Schema.Types.ObjectId,
			ref: 'Category',
			default: null,
		},

		categoryOrder: {
			type: Number,
			default: 0,
		},

		categoryProducts: {
			type: Number,
			default: 0,
		},
	},
	{ timestamps: true, collection: 'categories' },
);

export default CategorySchema;
