/**
 * npm run seed
 * wipes the DEV database and loads the same members, categories and products every time.
 * it refuses to touch the database of MONGO_PROD, or one that does not look like a test database.
 * with NODE_ENV=production it uses MONGO_PROD, and runs only when SEED_RESET=yes and
 * SEED_ADMIN_PASSWORD, SEED_SELLER_PASSWORD and SEED_BUYER_PASSWORD are set (see deploy/clicon.sh).
 */
import 'dotenv/config';
import { randomUUID } from 'crypto';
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
import ChatMessageSchema from '../src/schemas/ChatMessage.model';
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
import { ProductLabel } from '../src/libs/enums/product.enum';
import { LikeGroup } from '../src/libs/enums/like.enum';
import { PointType } from '../src/libs/enums/point.enum';
import {
	customerEmail,
	featuredBrands,
	seedArticleComments,
	seedArticles,
	seedCategories,
	seedCustomers,
	seedMembers,
	seedStores,
} from './seed.data';
import { SeedProduct, seedProducts } from './seed.products';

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

/** host and database name of an address, without the user and password **/
const databaseOf = (uri?: string) => {
	const [, host = '', name = ''] = uri?.match(/^mongodb(?:\+srv)?:\/\/(?:[^@/]*@)?([^/?]+)\/?([^?]*)/) ?? [];
	return { host: host.toLowerCase(), name: name || 'test' };
};

/** everything is deleted first, so a wrong address in .env must stop here **/
const checkDatabase = (uri: string) => {
	if (isProduction) {
		if (process.env.SEED_RESET === 'yes') return;
		throw new Error('This wipes the production database. Set SEED_RESET=yes to confirm');
	}
	const dev = databaseOf(uri);
	const prod = databaseOf(process.env.MONGO_PROD);
	const isLocal = /^(localhost|127\.0\.0\.1|mongo)(:\d+)?$/.test(dev.host);
	if (!isLocal && dev.host === prod.host && dev.name.toLowerCase() === prod.name.toLowerCase())
		throw new Error(
			`MONGO_DEV and MONGO_PROD are the same database "${dev.name}". Give MONGO_DEV its own database, nothing was deleted`,
		);
	if (!isLocal && !/test|dev|demo|local/i.test(dev.name) && process.env.SEED_RESET !== 'yes')
		throw new Error(
			`"${dev.name}" does not look like a test database, nothing was deleted. Check MONGO_DEV, or run SEED_RESET=yes npm run seed`,
		);
};

const copyImage = (name: string, target: string, from = target): string => {
	const dir = path.join(ROOT, 'uploads', target);
	fs.mkdirSync(dir, { recursive: true });
	const fileName = `seed-${name}.jpg`;
	fs.copyFileSync(path.join(IMAGES, from, `${name}.jpg`), path.join(dir, fileName));
	return `uploads/${target}/${fileName}`;
};

/** <name>-1.jpg, <name>-2.jpg ... **/
const photosOf = ([name, count]: SeedProduct['photos']) =>
	Array.from({ length: count }, (_, index) => copyImage(`${name}-${index + 1}`, 'product'));

async function seed() {
	const uri = isProduction ? process.env.MONGO_PROD : process.env.MONGO_DEV;
	if (!uri) throw new Error(`${isProduction ? 'MONGO_PROD' : 'MONGO_DEV'} is missing in .env`);
	/** checked before anything is wiped **/
	checkDatabase(uri);
	seedMembers.forEach((ele) => seedPassword(ele.memberType, ele.password));

	await mongoose.connect(uri);
	console.log('Seed: connected to', mongoose.connection.name);

	const Member = mongoose.model('Member', MemberSchema);
	const Category = mongoose.model('Category', CategorySchema);
	const Product = mongoose.model('Product', ProductSchema);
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
	const ChatMessage = mongoose.model('ChatMessage', ChatMessageSchema);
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
		ChatMessage,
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
	const daysBack = (days: number) => moment().subtract(days, 'days').toDate();
	for (const ele of seedMembers) {
		const { key, password, joinedDaysAgo, ...rest } = ele;
		const isStore = rest.memberType === MemberType.SELLER;
		const isPending = 'memberStatus' in rest;
		const member = await Member.create({
			...rest,
			memberPassword: await bcrypt.hash(seedPassword(rest.memberType, password), 10),
			memberStatus: isPending ? MemberStatus.PENDING : MemberStatus.ACTIVE,
			memberStoreLogo: isStore ? copyImage(key, 'member', 'store') : undefined,
			approvedAt: isStore && !isPending ? daysBack((joinedDaysAgo ?? 0) - 1) : undefined,
			memberVerified: !isPending,
			createdAt: daysBack(joinedDaysAgo ?? 450),
		});
		memberIds[key] = member._id;
	}

	/** CUSTOMERS: on a public server only the first three have a known password **/
	const customers = seedCustomers.map((ele, index) => {
		const [firstName, ...rest] = ele.name.split(' ');
		return {
			...ele,
			key: `customer${index}`,
			email: customerEmail(ele.name),
			orderAddress: {
				firstName,
				lastName: rest.join(' '),
				address: ele.address,
				country: ele.country ?? 'United States',
				region: ele.region,
				city: ele.city,
				zipCode: ele.zipCode,
				email: customerEmail(ele.name),
				phone: ele.phone,
			},
		};
	});
	for (const [index, ele] of customers.entries()) {
		const password =
			isProduction && index > 2 ? `customer-${index}-${randomUUID()}` : seedPassword(MemberType.USER, 'buyer1234');
		const member = await Member.create({
			memberType: MemberType.USER,
			memberEmail: ele.email,
			memberFullName: ele.name,
			memberPhone: ele.phone,
			memberPassword: await bcrypt.hash(password, 10),
			memberVerified: !ele.unverified,
			memberBillingAddress: ele.orderAddress,
			memberShippingAddress: ele.orderAddress,
			createdAt: daysBack(ele.joinedDaysAgo),
		});
		memberIds[ele.key] = member._id;
	}
	/** customers who were already members that long ago **/
	const customersSince = (days: number) => customers.filter((ele) => ele.joinedDaysAgo > days);

	/** CATEGORIES **/
	const categoryIds: { [key: string]: mongoose.Types.ObjectId } = {};
	for (const [index, ele] of seedCategories.entries()) {
		const category = await Category.create({
			categoryName: ele.categoryName,
			categorySlug: makeSlug(ele.categoryName),
			categoryImage: copyImage(`${ele.image}-1`, 'category', 'product'),
			categoryOrder: index,
		});
		categoryIds[ele.key] = category._id;
	}

	/** PRODUCTS: ratings, reviews and sales start at 0 and are counted from the seeded orders below **/
	const dealEndsAt = moment().add(16, 'days').add(21, 'hours').toDate();
	const products: any[] = [];
	for (const [index, ele] of seedProducts.entries()) {
		const product = await Product.create({
			productTitle: ele.title,
			productSlug: `${makeSlug(ele.title)}-${String(index + 1).padStart(3, '0')}`,
			productSku: ele.sku,
			productBrand: ele.brand,
			productCategoryId: categoryIds[ele.category],
			productPrice: ele.price,
			productSalePrice: ele.sale ?? null,
			productStock: ele.stock,
			productImages: photosOf(ele.photos),
			productDesc: ele.desc,
			productSpecs: ele.specs.map(([specName, specValue]) => ({ specName, specValue })),
			productOptions: ele.options ?? [],
			productTags: ele.tags,
			productLabel: ele.label ?? null,
			productDealEndsAt: ele.deal ? dealEndsAt : undefined,
			productViews: ele.popular * 83 + ((index * 37) % 71),
			memberId: memberIds[ele.seller],
			// new products first in "newest", mixed over the categories
			createdAt: daysBack(ele.label === ProductLabel.NEW ? 1 + (index % 6) : 130 + ((index * 29) % 90)),
		});
		products.push(product);
	}
	const productIndex = (sku: string) => seedProducts.findIndex((ele) => ele.sku === sku);

	/** BRANDS: the logos stay empty until the admin uploads files the store may use **/
	for (const [index, brandName] of featuredBrands.entries())
		await Brand.create({ brandName: brandName, brandFeatured: true, brandOrder: index });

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
			couponCode: 'SUMMER2026',
			couponType: CouponType.PERCENT,
			couponValue: 20,
			couponExpiresAt: moment().subtract(1, 'day').toDate(),
			couponDesc: 'Expired, for testing',
		},
	];
	for (const ele of coupons) await Coupon.create({ ...ele, memberId: memberIds.admin });

	/** ORDERS: a few past orders so Track Order, the buyer dashboard and the seller panel have data **/
	const flow = [OrderStatus.PLACED, OrderStatus.PACKAGING, OrderStatus.ON_THE_ROAD, OrderStatus.DELIVERED];
	const texts = {
		[OrderStatus.PLACED]: 'Your order has been confirmed.',
		[OrderStatus.PACKAGING]: 'Your order is successfully verified and the seller is packing it.',
		[OrderStatus.ON_THE_ROAD]: 'Your order is on the road. Our delivery man has picked it up.',
		[OrderStatus.DELIVERED]: 'Your order has been delivered. Thank you for shopping at Clicon!',
		[OrderStatus.CANCELLED]: 'You cancelled this order.',
	};
	interface SeedOrder {
		buyer: string;
		code: string;
		daysAgo: number;
		status: OrderStatus;
		method: PaymentMethod;
		items: [index: number, quantity: number][];
	}
	// emma has one order in every state, so all tabs of Order History can be tried
	const seedOrders: SeedOrder[] = [
		{
			buyer: 'customer0',
			code: '96459761',
			daysAgo: 20,
			status: OrderStatus.DELIVERED,
			method: PaymentMethod.CARD,
			items: [[productIndex('AB-SPK-RETRO'), 1]],
		},
		{
			buyer: 'customer0',
			code: '73519204',
			daysAgo: 3,
			status: OrderStatus.ON_THE_ROAD,
			method: PaymentMethod.CARD,
			items: [
				[productIndex('MBA-M2-256'), 1],
				[productIndex('AB-GAN-98'), 2],
				[productIndex('AB-KETTLE-GLASS'), 1],
			],
		},
		{
			buyer: 'customer0',
			code: '64028173',
			daysAgo: 9,
			status: OrderStatus.CANCELLED,
			method: PaymentMethod.CARD,
			items: [[productIndex('AB-FIT-RED'), 1]],
		},
		{
			buyer: 'customer0',
			code: '58210437',
			daysAgo: 0,
			status: OrderStatus.PLACED,
			method: PaymentMethod.CASH,
			items: [[productIndex('AB-TRI-MINI'), 1]],
		},
		{
			buyer: 'customer1',
			code: '41876520',
			daysAgo: 1,
			status: OrderStatus.PACKAGING,
			method: PaymentMethod.CARD,
			items: [
				[productIndex('XBX-ELITE2'), 1],
				[productIndex('AB-HS-GAME'), 1],
			],
		},
	];
	const sold = new Map<string, number>();
	let orderCount = 0;
	const createSeedOrder = async (ele: SeedOrder) => {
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
				orderAddress: customers.find((customer) => customer.key === ele.buyer)?.orderAddress,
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
			if (ele.status !== OrderStatus.CANCELLED)
				for (const item of items)
					sold.set(String(item.productId), (sold.get(String(item.productId)) ?? 0) + item.itemQuantity);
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
	const methods = [PaymentMethod.CARD, PaymentMethod.CARD, PaymentMethod.CARD, PaymentMethod.CASH];
	// a popular product is in the bag more often
	const bag = seedProducts.flatMap((ele, index) => Array<number>(ele.popular ** 2).fill(index));
	let historyCode = 40000000;
	for (let daysAgo = 59; daysAgo >= 1; daysAgo--) {
		const perDay = 1 + Math.floor(random() * (2 + (60 - daysAgo) / 18));
		for (let n = 0; n < perDay; n++) {
			const known = customersSince(daysAgo);
			const buyer = known[Math.floor(random() * known.length)].key;
			let status = OrderStatus.DELIVERED;
			if (random() < 0.06) status = OrderStatus.CANCELLED;
			else if (daysAgo <= 1) status = random() < 0.5 ? OrderStatus.PLACED : OrderStatus.PACKAGING;
			else if (daysAgo <= 2) status = OrderStatus.PACKAGING;
			else if (daysAgo <= 5) status = random() < 0.6 ? OrderStatus.ON_THE_ROAD : OrderStatus.DELIVERED;
			const lines = 1 + Math.floor(random() * 2);
			const items: SeedOrder['items'] = [];
			for (let l = 0; l < lines; l++) {
				const index = bag[Math.floor(random() * bag.length)];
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
	const replies = [
		'Thank you for taking the time! Enjoy it, and write to us any time.',
		'Happy to hear that. Thank you for choosing our store.',
		'Thanks for the honest words, we pass them on to the team.',
	];
	let reviewCount = 0;
	for (const [index, ele] of seedProducts.entries()) {
		for (const [r, [reviewRating, reviewContent]] of (ele.reviews ?? []).entries()) {
			const daysAgo = 12 + ((index * 7 + r * 31) % 96);
			const known = customersSince(daysAgo + 1);
			const buyer = known[(index * 5 + r * 3) % known.length].key;
			const [order] = await createSeedOrder({
				buyer: buyer,
				code: String(30000000 + index * 10 + r),
				daysAgo: daysAgo,
				status: OrderStatus.DELIVERED,
				method: methods[(index + r) % methods.length],
				items: [[index, 1]],
			});
			const reviewedAt = moment(order.deliveredAt).add(2 + (index % 5), 'days');
			const isAnswered = (index + r) % 3 === 0;
			await Review.create({
				reviewRating: reviewRating,
				reviewContent: reviewContent,
				reviewReply: isAnswered ? replies[index % replies.length] : undefined,
				repliedAt: isAnswered ? reviewedAt.clone().add(1, 'day').toDate() : undefined,
				productId: order.orderItems[0].productId,
				orderId: order._id,
				memberId: memberIds[buyer],
				sellerId: order.sellerId,
				createdAt: reviewedAt.toDate(),
			});
			await Member.updateOne({ _id: order.sellerId }, { $inc: { memberReviews: 1 } });
			reviewCount++;
		}
	}
	const ratingStats = await Review.aggregate([
		{ $group: { _id: '$productId', total: { $sum: 1 }, average: { $avg: '$reviewRating' } } },
	]);
	for (const stat of ratingStats) {
		await Product.updateOne(
			{ _id: stat._id },
			{ productReviews: stat.total, productRating: Math.round(stat.average * 10) / 10 },
		);
	}

	for (const [productId, quantity] of sold) await Product.updateOne({ _id: productId }, { productSold: quantity });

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

	/** BLOG: articles by the Clicon team, comments and likes by the customers **/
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
				memberId: memberIds[`customer${(index * 3 + c) % 16}`],
				createdAt: moment(createdAt)
					.add(c * 5 + 2, 'hours')
					.toDate(),
			});
			commentCount++;
		}
		const likers = customers.slice(index % 5, (index % 5) + 3 + ((index * 4) % 9));
		for (const { key } of likers) {
			await Like.create({ likeGroup: LikeGroup.ARTICLE, likeRefId: article._id, memberId: memberIds[key] });
		}
		await BoardArticle.updateOne({ _id: article._id }, { articleComments: howMany, articleLikes: likers.length });
	}

	/** FOLLOWS: buyers follow the stores they like, spread over 60 days for the seller growth chart **/
	const follows: { followerId: mongoose.Types.ObjectId; followingId: mongoose.Types.ObjectId; createdAt: Date }[] = [];
	for (const { key, joinedDaysAgo } of customers) {
		// emma follows two stores so the "Following" page has data at once
		const picked = key === 'customer0' ? ['northgate', 'loudroom'] : seedStores.filter(() => random() < 0.4);
		for (const store of picked) {
			follows.push({
				followerId: memberIds[key],
				followingId: memberIds[store],
				createdAt: moment()
					.subtract(Math.floor(random() * Math.min(joinedDaysAgo, 60)), 'days')
					.subtract(Math.floor(random() * 20), 'hours')
					.toDate(),
			});
		}
	}
	await Follow.insertMany(follows);
	for (const key of [...seedStores, ...customers.map((ele) => ele.key)]) {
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

	/** WISHLISTS **/
	for (const [index, { key }] of customers.entries()) {
		const wished = new Set(Array.from({ length: 2 + (index % 4) }, () => bag[Math.floor(random() * bag.length)]));
		for (const product of [...wished].map((ele) => products[ele])) {
			await Like.create({ likeGroup: LikeGroup.PRODUCT, likeRefId: product._id, memberId: memberIds[key] });
			await Product.updateOne({ _id: product._id }, { $inc: { productLikes: 1 } });
		}
	}

	/** SUPPORT: a few messages for the admin inbox **/
	await Inquiry.create([
		{
			inquiryName: customers[0].name,
			inquiryEmail: customers[0].email,
			inquirySubject: 'Change my delivery address',
			inquiryMessage:
				'Hi, order #73519204 is on its way, but I am away this weekend. Can it go to my neighbour in Apt 6?',
			memberId: memberIds.customer0,
		},
		{
			inquiryName: customers[9].name,
			inquiryEmail: customers[9].email,
			inquirySubject: 'Invoice for my company',
			inquiryMessage: 'Hello, I need an invoice with the name of my company for the docking station. How do I get one?',
			memberId: memberIds.customer9,
		},
		{
			inquiryStatus: InquiryStatus.ANSWERED,
			inquiryName: 'Claire Dubois',
			inquiryEmail: 'claire.dubois@example.com',
			inquirySubject: 'Do you ship to Canada?',
			inquiryMessage: 'I would like to buy the PlayStation 5. Do you ship to Montreal and how long does it take?',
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
	for (const key of seedStores) {
		const count = await Product.countDocuments({ memberId: memberIds[key] });
		await Member.updateOne({ _id: memberIds[key] }, { memberProducts: count });
	}

	console.log(
		`Seed: ${seedMembers.length + customers.length} members, ${seedCategories.length} categories, ${seedProducts.length} products, ${coupons.length} coupons, ${orderCount} orders, ${reviewCount} reviews, ${seedArticles.length} articles, ${commentCount} comments`,
	);
	console.log(
		isProduction
			? `Seed: admin@gmail.com, northgate@example.com and ${customers[0].email} use the SEED_..._PASSWORD values`
			: `Seed: admin@gmail.com / admin1234, northgate@example.com / seller1234, ${customers[0].email} / buyer1234`,
	);
	console.log(`Seed: coupons CLICON10, SAVE50, WELCOME5. Track order #96459761 with ${customers[0].email}`);
	await mongoose.disconnect();
}

seed().catch(async (err) => {
	console.log('Seed failed:', err instanceof Error ? err.message : err);
	await mongoose.disconnect();
	process.exit(1);
});
