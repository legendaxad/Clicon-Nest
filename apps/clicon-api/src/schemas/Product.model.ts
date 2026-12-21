import { Schema } from 'mongoose';
import { ProductLabel, ProductOptionGroup, ProductStatus } from '../libs/enums/product.enum';

const ProductOptionSchema = new Schema(
	{
		optionGroup: {
			type: String,
			enum: ProductOptionGroup,
			required: true,
		},

		optionValue: {
			type: String,
			required: true,
		},

		optionHex: {
			type: String,
		},

		optionPriceDelta: {
			type: Number,
			default: 0,
		},

		optionStock: {
			type: Number,
			default: 0,
		},
	},
	{ _id: false },
);

const ProductSpecSchema = new Schema(
	{
		specName: {
			type: String,
			required: true,
		},

		specValue: {
			type: String,
			required: true,
		},
	},
	{ _id: false },
);

const ProductSchema = new Schema(
	{
		productStatus: {
			type: String,
			enum: ProductStatus,
			default: ProductStatus.ACTIVE,
		},

		productTitle: {
			type: String,
			required: true,
		},

		productSlug: {
			type: String,
			required: true,
			unique: true,
		},

		productSku: {
			type: String,
			required: true,
		},

		productBrand: {
			type: String,
			required: true,
		},

		productCategoryId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Category',
		},

		productPrice: {
			type: Number,
			required: true,
		},

		productSalePrice: {
			type: Number,
			default: null,
		},

		productStock: {
			type: Number,
			default: 0,
		},

		productImages: {
			type: [String],
			required: true,
		},

		productDesc: {
			type: String,
		},

		productSpecs: {
			type: [ProductSpecSchema],
			default: [],
		},

		productOptions: {
			type: [ProductOptionSchema],
			default: [],
		},

		productTags: {
			type: [String],
			default: [],
		},

		productLabel: {
			type: String,
			enum: ProductLabel,
			default: null,
		},

		productDealEndsAt: {
			type: Date,
		},

		productViews: {
			type: Number,
			default: 0,
		},

		productLikes: {
			type: Number,
			default: 0,
		},

		productSold: {
			type: Number,
			default: 0,
		},

		productReviews: {
			type: Number,
			default: 0,
		},

		productRating: {
			type: Number,
			default: 0,
		},

		productRank: {
			type: Number,
			default: 0,
		},

		memberId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Member',
		},

		deletedAt: {
			type: Date,
		},
	},
	{ timestamps: true, collection: 'products' },
);

ProductSchema.index({ memberId: 1, productSku: 1 }, { unique: true });
ProductSchema.index({ productStatus: 1, productCategoryId: 1, productPrice: 1 });
ProductSchema.index(
	{ productTitle: 'text', productBrand: 'text', productTags: 'text' },
	{ weights: { productTitle: 5, productBrand: 3, productTags: 1 }, name: 'ProductTextIndex' },
);

export default ProductSchema;
