/**
 * npm run seed
 * wipes the DEV database and loads the same members, categories and products every time.
 * with NODE_ENV=production it uses MONGO_PROD, and runs only when SEED_RESET=yes and
 * SEED_ADMIN_PASSWORD, SEED_SELLER_PASSWORD and SEED_BUYER_PASSWORD are set (see deploy/clicon.sh).
 *
 * npm run seed:phones
 * wipes nothing: it only adds the phones of seed.phones.ts that the database does not have yet.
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
import FollowSchema from '../src/schemas/Follow.model';
import CouponSchema from '../src/schemas/Coupon.model';
import OrderSchema from '../src/schemas/Order.model';
import ReviewSchema from '../src/schemas/Review.model';
import CodeSchema from '../src/schemas/Code.model';
import NewsletterSchema from '../src/schemas/Newsletter.model';
import BoardArticleSchema from '../src/schemas/BoardArticle.model';
import CommentSchema from '../src/schemas/Comment.model';
import InquirySchema from '../src/schemas/Inquiry.model';
import BrandSchema from '../src/schemas/Brand.model';
import AlertSchema from '../src/schemas/Alert.model';
import NotificationSchema from '../src/schemas/Notification.model';
import PointHistorySchema from '../src/schemas/PointHistory.model';
import { makeSlug, POINTS_PER_DOLLAR_SPENT } from '../src/libs/config';
import { MemberStatus, MemberType } from '../src/libs/enums/member.enum';
import { CouponType } from '../src/libs/enums/coupon.enum';
import { OrderStatus, PaymentMethod, PaymentStatus } from '../src/libs/enums/order.enum';
import { CommentGroup } from '../src/libs/enums/comment.enum';
import { RANK_WEIGHTS } from '../../clicon-batch/src/lib/config';
import { InquiryStatus } from '../src/libs/enums/inquiry.enum';
import { LikeGroup } from '../src/libs/enums/like.enum';
import { PointType } from '../src/libs/enums/point.enum';
import {
	seedArticleComments,
	seedArticles,
	seedCategories,
	seedMembers,
	seedProducts,
	SeedProduct,
	seedShoppers,
} from './seed.data';
import { seedPhones } from './seed.phones';

const ROOT = process.cwd();
const IMAGES = path.join(ROOT, 'apps/clicon-api/seed/images');
const isProduction = process.env.NODE_ENV === 'production';

/** the passwords in seed.data.ts are public on GitHub, so a public server must bring its own **/
const seedPassword = (memberType: MemberType, devPassword: string): string => {
	if (!isProduction) return devPassword;
	const password = process.env[`SEED_${memberType === MemberType.USER ? 'BUYER' : memberType}_PASSWORD`];
	if (!password || password.length < 8) throw new Error(`SEED password for ${memberType} is missing or too short`);
	return password;
};

const copyImage = (name: string, target: string, from = 'product'): string => {
	const dir = path.join(ROOT, 'uploads', target);
	fs.mkdirSync(dir, { recursive: true });
	const fileName = `seed-${name}.jpg`;
	fs.copyFileSync(path.join(IMAGES, from, `${name}.jpg`), path.join(dir, fileName));
	return `uploads/${target}/${fileName}`;
};

interface ProductPlace {
	number: number; // makes the slug unique
	categoryId: mongoose.Types.ObjectId;
	memberId: mongoose.Types.ObjectId;
	createdAt: Date;
	dealEndsAt?: Date;
}

const createProduct = async (Product: mongoose.Model<any>, ele: SeedProduct, place: ProductPlace) => {
	return await Product.create({
		productTitle: ele.title,
		productSlug: `${makeSlug(ele.title)}-${String(place.number).padStart(3, '0')}`,
		productSku: ele.sku,
		productBrand: ele.brand,
		productCategoryId: place.categoryId,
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
		productDealEndsAt: ele.deal ? place.dealEndsAt : undefined,
		productRating: ele.rating,
		productReviews: ele.reviews,
		productSold: ele.sold,
		productViews: ele.views,
		productRank: Math.round(ele.sold / 10 + ele.views / 100 + ele.rating * 10),
		memberId: place.memberId,
		createdAt: place.createdAt,
	});
};

/** adds the phones that are missing and gives two older phones their own picture; everything else stays **/
const addPhones = async (Product: mongoose.Model<any>, Category: mongoose.Model<any>, Member: mongoose.Model<any>) => {
	const category = await Category.findOne({ categorySlug: makeSlug('SmartPhone') });
	if (!category) throw new Error('The SmartPhone category is missing, run npm run seed first');

	let added = 0;
	for (const [index, ele] of seedPhones.entries()) {
		if (await Product.exists({ productSku: ele.sku })) continue;
		const seller = await Member.findOne({ memberEmail: `${ele.seller}@clicon.com` });
		if (!seller) throw new Error(`The store ${ele.seller}@clicon.com is missing, run npm run seed first`);
		await createProduct(Product, ele, {
			number: seedProducts.length + index + 1,
			categoryId: category._id,
			memberId: seller._id,
			createdAt: moment()
				.subtract(seedPhones.length - index, 'minutes')
				.toDate(),
		});
		await Member.updateOne({ _id: seller._id }, { $inc: { memberProducts: 1 } });
		added++;
	}
	await Category.updateOne({ _id: category._id }, { $inc: { categoryProducts: added } });

	// these two used to show the photo of another phone
	const wrongPhotos = [
		{ sku: 'SAM-S21', from: 'vivo-y51', to: 'galaxy-s21' },
		{ sku: 'GGL-PX6P', from: 'oneplus-9-pro', to: 'pixel-6-pro' },
	];
	for (const { sku, from, to } of wrongPhotos) {
		await Product.updateOne(
			{ productSku: sku, productImages: [`uploads/product/seed-${from}.jpg`] },
			{ productImages: [copyImage(to, 'product')] },
		);
	}
	console.log(`Seed: ${added} new phones added`);
};

async function seed() {
	const onlyPhones = process.argv.includes('--phones');
	if (isProduction && !onlyPhones && process.env.SEED_RESET !== 'yes')
		throw new Error('This wipes the production database. Set SEED_RESET=yes to confirm');
	const uri = isProduction ? process.env.MONGO_PROD : process.env.MONGO_DEV;
	if (!uri) throw new Error(`${isProduction ? 'MONGO_PROD' : 'MONGO_DEV'} is missing in .env`);
	/** checked before anything is wiped **/
	if (!onlyPhones) seedMembers.forEach((ele) => seedPassword(ele.memberType, ele.password));

	await mongoose.connect(uri);
	console.log('Seed: connected to', mongoose.connection.name);

	const Member = mongoose.model('Member', MemberSchema);
	const Category = mongoose.model('Category', CategorySchema);
	const Product = mongoose.model('Product', ProductSchema);
	if (onlyPhones) {
		await addPhones(Product, Category, Member);
		return await mongoose.disconnect();
	}
	const View = mongoose.model('View', ViewSchema);
	const Like = mongoose.model('Like', LikeSchema);
	const Follow = mongoose.model('Follow', FollowSchema);
	const Coupon = mongoose.model('Coupon', CouponSchema);
	const Order = mongoose.model('Order', OrderSchema);
	const Code = mongoose.model('Code', CodeSchema);
	const Review = mongoose.model('Review', ReviewSchema);
	const Newsletter = mongoose.model('Newsletter', NewsletterSchema);
	const BoardArticle = mongoose.model('BoardArticle', BoardArticleSchema);
	const Comment = mongoose.model('Comment', CommentSchema);
	const Inquiry = mongoose.model('Inquiry', InquirySchema);
	const Brand = mongoose.model('Brand', BrandSchema);
	const Alert = mongoose.model('Alert', AlertSchema);
	const Notification = mongoose.model('Notification', NotificationSchema);
	const PointHistory = mongoose.model('PointHistory', PointHistorySchema);

	const models: mongoose.Model<any>[] = [
		Member,
		Category,
		Product,
		View,
		Like,
		Follow,
		Coupon,
		Order,
		Code,
		Newsletter,
		Review,
		BoardArticle,
		Comment,
		Inquiry,
		Brand,
		Alert,
		Notification,
		PointHistory,
	];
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
			memberPassword: await bcrypt.hash(seedPassword(rest.memberType, password), 10),
			memberStatus: rest.memberStatus ?? MemberStatus.ACTIVE,
			approvedAt: rest.memberStoreName && !rest.memberStatus ? new Date() : undefined,
			// sam and newshop stay unverified, so the verify email page can be tried
			memberVerified: !['buyer3', 'newshop'].includes(key),
		});
		memberIds[key] = member._id;
	}
	for (const [index, ele] of seedShoppers.entries()) {
		const createdAt = moment().subtract(ele.joinedDaysAgo, 'days').toDate();
		const member = await Member.create({
			memberType: MemberType.USER,
			memberEmail: `${ele.name.toLowerCase().replace(' ', '.')}@example.com`,
			memberFullName: ele.name,
			memberPassword: await bcrypt.hash(`shopper-${index}-${Date.now()}`, 10),
			memberVerified: true,
			createdAt: createdAt,
		});
		memberIds[`shopper${index}`] = member._id;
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
	const products: any[] = [];
	for (const [index, ele] of seedProducts.entries()) {
		const product = await createProduct(Product, ele, {
			number: index + 1,
			categoryId: categoryIds[ele.category],
			memberId: memberIds[ele.seller],
			dealEndsAt: dealEndsAt,
			// spread createdAt so "newest" sorting has an order
			createdAt: moment()
				.subtract(seedProducts.length - index, 'days')
				.toDate(),
		});
		products.push(product);
	}

	/** BRANDS: the logos stay empty until the admin uploads files the store may use **/
	const featuredBrands = ['Apple', 'Samsung', 'Sony', 'Xiaomi', 'LG', 'Logitech'];
	for (const [index, brandName] of featuredBrands.entries()) {
		if (!seedProducts.some((ele) => ele.brand === brandName)) continue;
		await Brand.create({ brandName: brandName, brandFeatured: true, brandOrder: index });
	}

	/** COUPONS **/
	const coupons = [
		{
			couponCode: 'CLICON10',
			couponType: CouponType.PERCENT,
			couponValue: 10,
			couponMinAmount: 100,
			couponDesc: '10% off orders over $100',
		},
		{
			couponCode: 'SAVE50',
			couponType: CouponType.FIXED,
			couponValue: 50,
			couponMinAmount: 500,
			couponMaxUses: 100,
			couponDesc: '$50 off orders over $500',
		},
		{ couponCode: 'WELCOME5', couponType: CouponType.PERCENT, couponValue: 5, couponDesc: '5% off your first order' },
		{
			couponCode: 'XMAS2025',
			couponType: CouponType.PERCENT,
			couponValue: 20,
			couponExpiresAt: moment().subtract(1, 'day').toDate(),
			couponDesc: 'Expired, for testing',
		},
	];
	for (const ele of coupons) await Coupon.create({ ...ele, memberId: memberIds.admin });

	/** ORDERS: a few past orders so Track Order, the buyer dashboard and the seller panel have data **/
	const addressOf = async (key: string) => {
		const member: any = await Member.findById(memberIds[key]).lean();
		const [firstName, ...rest] = member.memberFullName.split(' ');
		return {
			firstName,
			lastName: rest.join(' ') || firstName,
			address: '4140 Parker Rd. Allentown',
			country: 'United States',
			region: 'New Mexico',
			city: 'Allentown',
			zipCode: '31134',
			email: member.memberEmail,
			phone: '+1-202-555-0118',
		};
	};
	const flow = [OrderStatus.PLACED, OrderStatus.PACKAGING, OrderStatus.ON_THE_ROAD, OrderStatus.DELIVERED];
	const texts = {
		[OrderStatus.PLACED]: 'Your order has been confirmed.',
		[OrderStatus.PACKAGING]: 'Your order is successfully verified and the seller is packing it.',
		[OrderStatus.ON_THE_ROAD]: 'Your order is on the road. Our delivery man has picked it up.',
		[OrderStatus.DELIVERED]: 'Your order has been delivered. Thank you for shopping at Clicon!',
		[OrderStatus.CANCELLED]: 'You cancelled this order.',
	};
	const seedOrders = [
		{
			buyer: 'buyer1',
			code: '96459761',
			daysAgo: 20,
			status: OrderStatus.DELIVERED,
			method: PaymentMethod.CARD,
			items: [[5, 1]],
		},
		{
			buyer: 'buyer1',
			code: '73519204',
			daysAgo: 3,
			status: OrderStatus.ON_THE_ROAD,
			method: PaymentMethod.PAYPAL,
			items: [
				[0, 1],
				[12, 2],
				[21, 1],
			],
		},
		{
			buyer: 'buyer1',
			code: '58210437',
			daysAgo: 0,
			status: OrderStatus.PLACED,
			method: PaymentMethod.CASH,
			items: [[30, 1]],
		},
		{
			buyer: 'buyer2',
			code: '41876520',
			daysAgo: 1,
			status: OrderStatus.PACKAGING,
			method: PaymentMethod.CARD,
			items: [
				[8, 1],
				[9, 1],
			],
		},
	];
	let orderCount = 0;
	const createSeedOrder = async (ele: (typeof seedOrders)[number]) => {
		const created: any[] = [];
		const placedAt = moment().subtract(ele.daysAgo, 'days').subtract(2, 'hours');
		const lines = ele.items.map(([index, quantity]) => {
			const product = products[index];
			const options = [...new Set<string>(product.productOptions.map((o: any) => o.optionGroup))].map((group) =>
				product.productOptions.find((o: any) => o.optionGroup === group),
			);
			const delta = options.reduce((sum: number, o: any) => sum + (o.optionPriceDelta ?? 0), 0);
			return {
				sellerId: String(product.memberId),
				productId: product._id,
				itemTitle: product.productTitle,
				itemImage: product.productImages[0],
				itemSku: product.productSku,
				itemPrice: (product.productSalePrice ?? product.productPrice) + delta,
				itemQuantity: quantity,
				itemOptions: options.map((o: any) => ({ optionGroup: o.optionGroup, optionValue: o.optionValue })),
			};
		});
		const sellers = [...new Set(lines.map((line) => line.sellerId))];
		const steps =
			ele.status === OrderStatus.CANCELLED
				? [OrderStatus.PLACED, OrderStatus.CANCELLED]
				: flow.slice(0, flow.indexOf(ele.status) + 1);
		for (const [index, sellerId] of sellers.entries()) {
			const items = lines.filter((line) => line.sellerId === sellerId).map(({ sellerId: _, ...item }) => item);
			const subtotal = items.reduce((sum, item) => sum + item.itemPrice * item.itemQuantity, 0);
			const shipping = index === 0 && subtotal < 100 ? 10 : 0;
			const order = await Order.create({
				orderCode: sellers.length > 1 ? `${ele.code}-${index + 1}` : ele.code,
				orderGroupCode: ele.code,
				orderStatus: ele.status,
				paymentMethod: ele.method,
				paymentStatus:
					ele.method === PaymentMethod.CASH && ele.status !== OrderStatus.DELIVERED
						? PaymentStatus.UNPAID
						: ele.status === OrderStatus.CANCELLED
							? PaymentStatus.REFUNDED
							: PaymentStatus.PAID,
				orderPaymentCard: ele.method === PaymentMethod.CARD ? '•••• 4242' : undefined,
				orderItems: items,
				orderSubtotal: subtotal,
				orderShipping: shipping,
				orderTotal: subtotal + shipping,
				orderAddress: await addressOf(ele.buyer),
				orderActivities: steps.map((status, step) => ({
					activityStatus: status,
					activityText: texts[status],
					createdAt: placedAt
						.clone()
						.add(step * 18, 'hours')
						.toDate(),
				})),
				expectedAt: placedAt.clone().add(5, 'days').toDate(),
				deliveredAt: ele.status === OrderStatus.DELIVERED ? placedAt.clone().add(54, 'hours').toDate() : undefined,
				cancelledAt: ele.status === OrderStatus.CANCELLED ? placedAt.clone().add(5, 'hours').toDate() : undefined,
				memberId: memberIds[ele.buyer],
				sellerId: new mongoose.Types.ObjectId(sellerId),
				createdAt: placedAt.toDate(),
			});
			created.push(order);
			await Member.updateOne({ _id: sellerId }, { $inc: { memberSales: 1 } });
			orderCount++;
		}
		await Member.updateOne({ _id: memberIds[ele.buyer] }, { $inc: { memberOrders: 1 } });
		return created;
	};
	for (const ele of seedOrders) await createSeedOrder(ele);

	/** SALES HISTORY: 60 days of orders that slowly grow, so the admin and seller charts have a real shape **/
	let randomSeed = 7;
	const random = () => {
		randomSeed = (randomSeed * 16807) % 2147483647;
		return (randomSeed - 1) / 2147483646;
	};
	const methods = [
		PaymentMethod.CARD,
		PaymentMethod.CARD,
		PaymentMethod.PAYPAL,
		PaymentMethod.CASH,
		PaymentMethod.VENMO,
		PaymentMethod.AMAZON_PAY,
	];
	const shoppers = ['buyer1', 'buyer2', 'buyer3', ...seedShoppers.map((_, index) => `shopper${index}`)];
	let historyCode = 40000000;
	for (let daysAgo = 59; daysAgo >= 1; daysAgo--) {
		const perDay = 1 + Math.floor(random() * (2 + (60 - daysAgo) / 18));
		for (let n = 0; n < perDay; n++) {
			const buyer = shoppers[Math.floor(random() * shoppers.length)];
			if (buyer.startsWith('shopper') && seedShoppers[Number(buyer.slice(7))].joinedDaysAgo < daysAgo) continue;
			let status = OrderStatus.DELIVERED;
			if (random() < 0.06) status = OrderStatus.CANCELLED;
			else if (daysAgo <= 1) status = random() < 0.5 ? OrderStatus.PLACED : OrderStatus.PACKAGING;
			else if (daysAgo <= 2) status = OrderStatus.PACKAGING;
			else if (daysAgo <= 5) status = random() < 0.6 ? OrderStatus.ON_THE_ROAD : OrderStatus.DELIVERED;
			const lines = 1 + Math.floor(random() * 2);
			const items: number[][] = [];
			for (let l = 0; l < lines; l++) {
				const index = Math.floor(random() * seedProducts.length);
				if (!items.some(([used]) => used === index)) items.push([index, random() < 0.8 ? 1 : 2]);
			}
			await createSeedOrder({
				buyer: buyer,
				code: String(historyCode++),
				daysAgo: daysAgo,
				status: status,
				method: methods[Math.floor(random() * methods.length)],
				items: items,
			});
		}
	}

	/** REVIEWS: every review comes from a real delivered order, so the buyers also get a long order history **/
	const reviewTexts: { [rating: number]: string[] } = {
		5: [
			'Excellent product, works exactly as described. Fast delivery too.',
			'Love it! Great quality for the price and the seller packed it very well.',
			'Perfect. I use it every day and it has been flawless so far.',
		],
		4: [
			'Very good overall. Battery and build are great, the box was a bit damaged.',
			'Good value. Setup took a few minutes but it works well.',
			'Happy with it, would buy again. Shipping took a day longer than expected.',
		],
		3: ['It is okay. Does the job, but I expected a little more for this price.'],
		2: ['Not great. It works, but the quality feels cheap.'],
	};
	const reviewers = ['buyer1', 'buyer2', 'buyer3'];
	let reviewCount = 0;
	for (const [index, ele] of seedProducts.entries()) {
		const howMany = index % 4 === 3 ? 0 : (index % 3) + 1;
		for (let r = 0; r < howMany; r++) {
			const buyer = reviewers[(index + r) % reviewers.length];
			const [order] = await createSeedOrder({
				buyer: buyer,
				code: String(30000000 + index * 10 + r),
				daysAgo: 25 + ((index * 7 + r * 13) % 90),
				status: OrderStatus.DELIVERED,
				method: [PaymentMethod.CARD, PaymentMethod.PAYPAL, PaymentMethod.CASH][(index + r) % 3],
				items: [[index, 1]],
			});
			// ratings stay close to the rating in the seed data
			const rating = Math.max(2, Math.min(5, Math.round(ele.rating) - (r === 2 ? 1 : 0)));
			const pool = reviewTexts[rating];
			await Review.create({
				reviewRating: rating,
				reviewContent: pool[(index + r) % pool.length],
				reviewReply: r === 0 && index % 2 === 0 ? 'Thank you for your review! We are glad you like it.' : undefined,
				repliedAt: r === 0 && index % 2 === 0 ? order.createdAt : undefined,
				productId: order.orderItems[0].productId,
				orderId: order._id,
				memberId: memberIds[buyer],
				sellerId: order.sellerId,
				createdAt: moment(order.deliveredAt).add(1, 'days').toDate(),
			});
			await Member.updateOne({ _id: order.sellerId }, { $inc: { memberReviews: 1 } });
			reviewCount++;
		}
	}
	// one cancelled order, so every tab of Order History has something
	await createSeedOrder({
		buyer: 'buyer1',
		code: '64028173',
		daysAgo: 9,
		status: OrderStatus.CANCELLED,
		method: PaymentMethod.CASH,
		items: [[17, 1]],
	});
	const ratingStats = await Review.aggregate([
		{ $group: { _id: '$productId', total: { $sum: 1 }, average: { $avg: '$reviewRating' } } },
	]);
	await Product.updateMany({}, { productReviews: 0, productRating: 0 });
	for (const stat of ratingStats) {
		await Product.updateOne(
			{ _id: stat._id },
			{ productReviews: stat.total, productRating: Math.round(stat.average * 10) / 10 },
		);
	}

	/** SAVED ADDRESS for kevin (screens 27, 31, 34) **/
	const kevinAddress = await addressOf('buyer1');
	await Member.updateOne(
		{ _id: memberIds.buyer1 },
		{
			memberPhone: '+1-202-555-0118',
			memberBillingAddress: kevinAddress,
			memberShippingAddress: kevinAddress,
		},
	);

	/** LOYALTY POINTS: every delivered order earned its points, exactly like in the API **/
	const delivered = await Order.find({ orderStatus: OrderStatus.DELIVERED }).lean();
	for (const order of delivered) {
		const points = Math.floor((order.orderTotal - (order.orderShipping ?? 0)) * POINTS_PER_DOLLAR_SPENT);
		if (points < 1) continue;
		await PointHistory.create({
			pointType: PointType.EARNED,
			pointAmount: points,
			orderId: order._id,
			orderCode: order.orderCode,
			memberId: order.memberId,
			createdAt: order.deliveredAt ?? order.createdAt,
		});
		await Member.updateOne({ _id: order.memberId }, { $inc: { memberPoints: points } });
	}

	/** BLOG: articles by the Clicon team, comments and likes by the buyers **/
	const commenters = ['buyer1', 'buyer2', 'buyer3', 'techstore'];
	let commentCount = 0;
	for (const [index, ele] of seedArticles.entries()) {
		const createdAt = moment().subtract(ele.daysAgo, 'days').toDate();
		const article = await BoardArticle.create({
			articleCategory: ele.category,
			articleTitle: ele.title,
			articleSummary: ele.summary,
			articleContent: ele.content.join('\n\n'),
			articleImage: copyImage(ele.image, 'article', 'article'),
			articleTags: ele.tags,
			articleViews: ele.views,
			memberId: memberIds.admin,
			createdAt: createdAt,
		});
		const howMany = 1 + (index % 4);
		for (let c = 0; c < howMany; c++) {
			await Comment.create({
				commentGroup: CommentGroup.ARTICLE,
				commentContent: seedArticleComments[(index + c) % seedArticleComments.length],
				commentRefId: article._id,
				memberId: memberIds[commenters[(index + c) % commenters.length]],
				createdAt: moment(createdAt)
					.add(c + 1, 'hours')
					.toDate(),
			});
			commentCount++;
		}
		const likers = ['buyer1', 'buyer2', 'buyer3'].slice(0, (index % 3) + 1);
		for (const key of likers) {
			await Like.create({ likeGroup: LikeGroup.ARTICLE, likeRefId: article._id, memberId: memberIds[key] });
		}
		await BoardArticle.updateOne({ _id: article._id }, { articleComments: howMany, articleLikes: likers.length });
	}

	/** FOLLOWS: buyers follow the stores they like, spread over 60 days for the seller growth chart **/
	const stores = ['techstore', 'gadgethub', 'smarthome'];
	const follows: { followerId: mongoose.Types.ObjectId; followingId: mongoose.Types.ObjectId; createdAt: Date }[] = [];
	for (const buyer of shoppers) {
		// kevin follows two stores so the "Following" page has data at once
		const picked = buyer === 'buyer1' ? ['techstore', 'gadgethub'] : stores.filter(() => random() < 0.65);
		for (const store of picked) {
			const daysAgo = Math.floor(random() * 60);
			follows.push({
				followerId: memberIds[buyer],
				followingId: memberIds[store],
				createdAt: moment()
					.subtract(daysAgo, 'days')
					.subtract(Math.floor(random() * 20), 'hours')
					.toDate(),
			});
		}
	}
	await Follow.insertMany(follows);
	for (const key of [...stores, ...shoppers]) {
		const id = String(memberIds[key]);
		await Member.updateOne(
			{ _id: memberIds[key] },
			{
				memberFollowers: follows.filter((ele) => String(ele.followingId) === id).length,
				memberFollowings: follows.filter((ele) => String(ele.followerId) === id).length,
			},
		);
	}
	console.log(`Seed: ${follows.length} follows`);

	/** SUPPORT: a few messages for the admin inbox **/
	await Inquiry.create([
		{
			inquiryName: 'Kevin Brown',
			inquiryEmail: 'kevin@clicon.com',
			inquirySubject: 'Change my delivery address',
			inquiryMessage: 'Hi, I placed order #96459761 and moved last week. Can I still change the delivery address?',
			memberId: memberIds.buyer1,
		},
		{
			inquiryStatus: InquiryStatus.ANSWERED,
			inquiryName: 'Lisa Park',
			inquiryEmail: 'lisa.park@example.com',
			inquirySubject: 'Do you ship to Canada?',
			inquiryMessage: 'I would like to buy a PS5 bundle. Do you ship to Toronto and how long does it take?',
		},
	]);

	/** RANK: same formula as the nightly BATCH_PRODUCT_RANK job **/
	await Product.updateMany(
		{},
		[
			{
				$set: {
					productRank: {
						$round: [
							{
								$add: [
									{ $multiply: ['$productSold', RANK_WEIGHTS.sold] },
									{ $multiply: ['$productLikes', RANK_WEIGHTS.likes] },
									{ $multiply: ['$productViews', RANK_WEIGHTS.views] },
									{ $multiply: ['$productRating', '$productReviews', RANK_WEIGHTS.ratingPerReview] },
								],
							},
							0,
						],
					},
				},
			},
		],
		{ updatePipeline: true },
	);

	/** COUNTERS **/
	for (const key of Object.keys(categoryIds)) {
		const count = await Product.countDocuments({ productCategoryId: categoryIds[key] });
		await Category.updateOne({ _id: categoryIds[key] }, { categoryProducts: count });
	}
	for (const key of ['techstore', 'gadgethub', 'smarthome']) {
		const count = await Product.countDocuments({ memberId: memberIds[key] });
		await Member.updateOne({ _id: memberIds[key] }, { memberProducts: count });
	}

	await addPhones(Product, Category, Member);

	console.log(
		`Seed: ${seedMembers.length + seedShoppers.length} members, ${seedCategories.length} categories, ${seedProducts.length + seedPhones.length} products, ${coupons.length} coupons, ${orderCount} orders, ${reviewCount} reviews, ${seedArticles.length} articles, ${commentCount} comments`,
	);
	console.log(
		isProduction
			? 'Seed: admin@clicon.com, techstore@clicon.com and kevin@clicon.com use the SEED_..._PASSWORD values'
			: 'Seed: admin@clicon.com / admin1234, techstore@clicon.com / seller1234, kevin@clicon.com / buyer1234',
	);
	console.log('Seed: coupons CLICON10, SAVE50, WELCOME5. Track order #96459761 with kevin@clicon.com');
	await mongoose.disconnect();
}

seed().catch(async (err) => {
	console.log('Seed failed:', err instanceof Error ? err.message : err);
	await mongoose.disconnect();
	process.exit(1);
});
