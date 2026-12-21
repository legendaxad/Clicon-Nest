/**
 * npm run seed
 * wipes the DEV database and loads the same members, categories and products every time.
 * it never runs with NODE_ENV=production.
 */
import 'dotenv/config';
import * as fs from 'fs';
import * as path from 'path';
import mongoose from 'mongoose';
import * as bcrypt from 'bcryptjs';
import moment from 'moment';
import MemberSchema from '../src/schemas/Member.model';
import CategorySchema from '../src/schemas/Category.model';
import ProductSchema from '../src/schemas/Product.model';
import ViewSchema from '../src/schemas/View.model';
import LikeSchema from '../src/schemas/Like.model';
import { makeSlug } from '../src/libs/config';
import { MemberStatus } from '../src/libs/enums/member.enum';
import { seedCategories, seedMembers, seedProducts } from './seed.data';

const ROOT = path.join(__dirname, '../../..');
const IMAGES = path.join(__dirname, 'images/product');

const copyImage = (name: string, target: string): string => {
	const dir = path.join(ROOT, 'uploads', target);
	fs.mkdirSync(dir, { recursive: true });
	const fileName = `seed-${name}.jpg`;
	fs.copyFileSync(path.join(IMAGES, `${name}.jpg`), path.join(dir, fileName));
	return `uploads/${target}/${fileName}`;
};

async function seed() {
	if (process.env.NODE_ENV === 'production') throw new Error('Seed is for the development database only');
	const uri = process.env.MONGO_DEV;
	if (!uri) throw new Error('MONGO_DEV is missing in .env');

	await mongoose.connect(uri);
	console.log('Seed: connected to', mongoose.connection.name);

	const Member = mongoose.model('Member', MemberSchema);
	const Category = mongoose.model('Category', CategorySchema);
	const Product = mongoose.model('Product', ProductSchema);
	const View = mongoose.model('View', ViewSchema);
	const Like = mongoose.model('Like', LikeSchema);

	const models: mongoose.Model<any>[] = [Member, Category, Product, View, Like];
	for (const model of models) {
		await model.deleteMany({});
		await model.syncIndexes();
	}
	console.log('Seed: collections wiped');

	/** MEMBERS **/
	const memberIds: { [key: string]: mongoose.Types.ObjectId } = {};
	for (const ele of seedMembers) {
		const { key, password, ...rest } = ele as any;
		const member = await Member.create({
			...rest,
			memberPassword: await bcrypt.hash(password, 10),
			memberStatus: rest.memberStatus ?? MemberStatus.ACTIVE,
			approvedAt: rest.memberStoreName && !rest.memberStatus ? new Date() : undefined,
		});
		memberIds[key] = member._id;
	}

	/** CATEGORIES **/
	const categoryIds: { [key: string]: mongoose.Types.ObjectId } = {};
	for (const [index, ele] of seedCategories.entries()) {
		const category = await Category.create({
			categoryName: ele.categoryName,
			categorySlug: makeSlug(ele.categoryName),
			categoryImage: copyImage(ele.image, 'category'),
			categoryOrder: index,
		});
		categoryIds[ele.key] = category._id;
	}

	/** PRODUCTS **/
	const dealEndsAt = moment().add(16, 'days').add(21, 'hours').toDate();
	for (const [index, ele] of seedProducts.entries()) {
		await Product.create({
			productTitle: ele.title,
			productSlug: `${makeSlug(ele.title)}-${String(index + 1).padStart(3, '0')}`,
			productSku: ele.sku,
			productBrand: ele.brand,
			productCategoryId: categoryIds[ele.category],
			productPrice: ele.price,
			productSalePrice: ele.sale ?? null,
			productStock: ele.stock,
			productImages: ele.images.map((name) => copyImage(name, 'product')),
			productDesc:
				ele.desc ??
				`${ele.title}. Brand new and sealed, shipped by ${ele.seller === 'techstore' ? 'Tech Store' : ele.seller === 'gadgethub' ? 'Gadget Hub' : 'Smart Home Pro'} with a 12 month warranty and free returns within 30 days.`,
			productSpecs: (
				ele.specs ?? [
					['Brand', ele.brand],
					['Warranty', '12 months'],
				]
			).map(([specName, specValue]) => ({
				specName,
				specValue,
			})),
			productOptions: ele.options ?? [],
			productTags: ele.tags,
			productLabel: ele.label ?? null,
			productDealEndsAt: ele.deal ? dealEndsAt : undefined,
			productRating: ele.rating,
			productReviews: ele.reviews,
			productSold: ele.sold,
			productViews: ele.views,
			productRank: Math.round(ele.sold / 10 + ele.views / 100 + ele.rating * 10),
			memberId: memberIds[ele.seller],
			// spread createdAt so "newest" sorting has an order
			createdAt: moment()
				.subtract(seedProducts.length - index, 'days')
				.toDate(),
		});
	}

	/** COUNTERS **/
	for (const key of Object.keys(categoryIds)) {
		const count = await Product.countDocuments({ productCategoryId: categoryIds[key] });
		await Category.updateOne({ _id: categoryIds[key] }, { categoryProducts: count });
	}
	for (const key of ['techstore', 'gadgethub', 'smarthome']) {
		const count = await Product.countDocuments({ memberId: memberIds[key] });
		await Member.updateOne({ _id: memberIds[key] }, { memberProducts: count });
	}

	console.log(
		`Seed: ${seedMembers.length} members, ${seedCategories.length} categories, ${seedProducts.length} products`,
	);
	console.log('Seed: admin@clicon.com / admin1234, techstore@clicon.com / seller1234, kevin@clicon.com / buyer1234');
	await mongoose.disconnect();
}

seed().catch(async (err) => {
	console.log('Seed failed:', err instanceof Error ? err.message : err);
	await mongoose.disconnect();
	process.exit(1);
});
