import { Schema } from 'mongoose';
import { BrandStatus } from '../libs/enums/brand.enum';

/** extra facts about a brand; products keep their brand as text in productBrand, matched by brandName **/
const BrandSchema = new Schema(
	{
		brandName: {
			type: String,
			required: true,
			unique: true,
			trim: true,
		},

		brandStatus: {
			type: String,
			enum: BrandStatus,
			default: BrandStatus.ACTIVE,
		},

		brandLogo: {
			type: String,
			default: '',
		},

		brandDesc: {
			type: String,
		},

		/** shown first on the home page and in the menu **/
		brandFeatured: {
			type: Boolean,
			default: false,
		},

		brandOrder: {
			type: Number,
			default: 0,
		},
	},
	{ timestamps: true, collection: 'brands' },
);

export default BrandSchema;
