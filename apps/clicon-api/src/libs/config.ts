import { ObjectId } from 'bson';
import { v4 as uuidv4 } from 'uuid';
import { CardBrand, MemberType } from './enums/member.enum';
import { ShippingMethod } from './enums/order.enum';

export const availableMemberSorts = ['createdAt', 'updatedAt', 'memberOrders', 'memberReviews', 'memberSales'];

export const shapeIntoMongoObjectId = (target: any) => {
	return typeof target === 'string' ? new ObjectId(target) : target;
};

/** escapes user text before it goes into a RegExp search **/
export const escapeRegex = (text: string): string => {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

/** AUTH: how long a guard may trust the role and status it read from the database **/
export const MEMBER_CACHE_SECONDS = 15;

/** GRAPHQL: the deepest query the website sends is 6 levels **/
export const MAX_QUERY_DEPTH = 10;

/** IMAGE UPLOADER: who may upload to each folder **/
export const uploadTargetRoles: Record<string, MemberType[]> = {
	member: [MemberType.USER, MemberType.SELLER, MemberType.ADMIN],
	store: [MemberType.SELLER, MemberType.ADMIN],
	product: [MemberType.SELLER, MemberType.ADMIN],
	category: [MemberType.ADMIN],
	article: [MemberType.ADMIN],
	brand: [MemberType.ADMIN],
};
export const availableUploadTargets = Object.keys(uploadTargetRoles);
export const validMimeTypes = ['image/png', 'image/jpg', 'image/jpeg', 'image/webp'];
/** the extension comes from the checked mime type, so "page.html" sent as an image is never served as a page **/
export const getSerialForImage = (mimetype: string) => {
	const ext = mimetype === 'image/png' ? '.png' : mimetype === 'image/webp' ? '.webp' : '.jpg';
	return uuidv4() + ext;
};

/** FOLLOW **/
export const availableFollowSorts = ['createdAt', 'updatedAt'];

/** PRODUCT **/
export const availableProductSorts = [
	'createdAt',
	'updatedAt',
	'productFinalPrice',
	'productViews',
	'productLikes',
	'productSold',
	'productRating',
	'productRank',
	'productStock',
];
export const availableCategorySorts = ['categoryOrder', 'categoryName', 'categoryProducts', 'createdAt'];

/** prices are stored in USD, the top bar switch converts with these fixed rates **/
export const currencyRates = [
	{ currencyCode: 'USD', currencySymbol: '$', currencyRate: 1 },
	{ currencyCode: 'EUR', currencySymbol: '€', currencyRate: 0.92 },
	{ currencyCode: 'KRW', currencySymbol: '₩', currencyRate: 1380 },
	{ currencyCode: 'UZS', currencySymbol: "so'm", currencyRate: 12650 },
];

export const makeSlug = (text: string): string => {
	return text
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9\s-]/g, '')
		.replace(/\s+/g, '-')
		.replace(/-+/g, '-')
		.slice(0, 80);
};

/** ORDER **/
export const availableOrderSorts = ['createdAt', 'updatedAt', 'orderTotal'];

/** shippingFreeFrom: from this amount (USD, after the coupon) the shipping is free **/
export const shippingMethods = [
	{ shippingMethod: ShippingMethod.STANDARD, shippingFee: 10, shippingFreeFrom: 100, shippingDays: 5 },
	{ shippingMethod: ShippingMethod.EXPRESS, shippingFee: 25, shippingFreeFrom: null, shippingDays: 2 },
];

/** PAYMENT **/
export const PAYMENT_CURRENCY = 'usd';
export const PAYMENT_SESSION_MINUTES = 31; // the provider needs at least 30

/** LOYALTY POINTS: 1 point per dollar of a delivered order, 100 points are worth $1 **/
export const POINTS_PER_DOLLAR_SPENT = 1;
export const POINTS_FOR_ONE_DOLLAR = 100;
export const POINTS_MAX_SHARE = 0.5; // points pay at most half of the products

/** ASSISTANT: answers per day for the whole store (ASSISTANT_DAILY_LIMIT in .env changes it) **/
export const ASSISTANT_DAILY_LIMIT = 500;
export const ASSISTANT_MAX_STEPS = 6;

/** CHAT: what one member can write in a window, and what one connection can ask **/
export const CHAT_HISTORY = 50;
export const CHAT_MAX_LENGTH = 500;
export const CHAT_MAX_PAYLOAD = 8192; // bytes, a login token has to fit too
export const CHAT_WINDOW_SECONDS = 10;
export const CHAT_MESSAGES_PER_WINDOW = 5;
export const CHAT_REQUESTS_PER_WINDOW = 30;
export const CHAT_PING_SECONDS = 30;

/** ALERTS **/
export const MAX_ALERTS = 50;

/** 8 digits like the Figma Track Order (#96459761) **/
export const makeOrderCode = (): string => {
	return String(Math.floor(10000000 + Math.random() * 90000000));
};

export const roundMoney = (value: number): number => Math.round(value * 100) / 100;

/** AGGREGATION **/
/** never sent to other members: password, email, phone, saved addresses and cards **/
export const memberPrivateFields = {
	memberPassword: 0,
	passwordChangedAt: 0,
	memberEmail: 0,
	memberPhone: 0,
	memberBillingAddress: 0,
	memberShippingAddress: 0,
	memberCards: 0,
	memberPoints: 0,
	paymentCustomerId: 0,
};

/** what a seller sees about a buyer who follows the store: no email, phone or addresses **/
export const followerPublicFields = {
	memberFullName: 1,
	memberImage: 1,
	memberType: 1,
	memberStatus: 1,
	memberAuthType: 1,
	memberVerified: 1,
	memberProducts: 1,
	memberSales: 1,
	memberOrders: 1,
	memberReviews: 1,
	memberLikes: 1,
	memberViews: 1,
	memberFollowers: 1,
	memberFollowings: 1,
	createdAt: 1,
	updatedAt: 1,
};

export const lookupMember = {
	$lookup: {
		from: 'members',
		localField: 'memberId',
		foreignField: '_id',
		pipeline: [{ $project: memberPrivateFields }],
		as: 'memberData',
	},
};

/** the chat is public, so only what everybody may see **/
export const lookupChatMember = {
	$lookup: {
		from: 'members',
		localField: 'memberId',
		foreignField: '_id',
		pipeline: [{ $project: { memberFullName: 1, memberImage: 1, memberType: 1 } }],
		as: 'memberData',
	},
};

export const lookupSeller = {
	$lookup: {
		from: 'members',
		localField: 'sellerId',
		foreignField: '_id',
		pipeline: [{ $project: memberPrivateFields }],
		as: 'sellerData',
	},
};

export const lookupCategory = {
	$lookup: {
		from: 'categories',
		localField: 'productCategoryId',
		foreignField: '_id',
		as: 'categoryData',
	},
};

export const lookupAuthMemberLiked = (memberId: any, targetRefId: string = '$_id') => {
	return {
		$lookup: {
			from: 'likes',
			let: {
				localLikeRefId: targetRefId,
				localMemberId: memberId,
				localMyFavorite: true,
			},
			pipeline: [
				{
					$match: {
						$expr: {
							$and: [{ $eq: ['$likeRefId', '$$localLikeRefId'] }, { $eq: ['$memberId', '$$localMemberId'] }],
						},
					},
				},
				{
					$project: {
						_id: 0,
						memberId: 1,
						likeRefId: 1,
						myFavorite: '$$localMyFavorite',
					},
				},
			],
			as: 'meLiked',
		},
	};
};

export const lookupFavorite = {
	$lookup: {
		from: 'members',
		localField: 'favoriteProduct.memberId',
		foreignField: '_id',
		pipeline: [{ $project: memberPrivateFields }],
		as: 'favoriteProduct.memberData',
	},
};

export const lookupVisit = {
	$lookup: {
		from: 'members',
		localField: 'visitedProduct.memberId',
		foreignField: '_id',
		pipeline: [{ $project: memberPrivateFields }],
		as: 'visitedProduct.memberData',
	},
};

/** Account codes (forgot password, verify email) **/
export const CODE_MINUTES = 15;
export const CODE_MAX_ATTEMPTS = 5;
export const CODE_RESEND_SECONDS = 60;
export const NEWSLETTER_COUPON = 'WELCOME5';

/** Saved cards live at the payment provider, this turns its brand name into ours **/
export const getCardBrand = (brand: string): CardBrand => {
	return Object.values(CardBrand).find((ele) => ele === brand.toUpperCase()) ?? CardBrand.OTHER;
};

/** Reviews **/
export const availableReviewSorts = ['createdAt', 'reviewRating'];

export const lookupReviewProduct = {
	$lookup: {
		from: 'products',
		localField: 'productId',
		foreignField: '_id',
		pipeline: [
			{ $project: { productTitle: 1, productImages: 1, productPrice: 1, productSalePrice: 1, productStatus: 1 } },
		],
		as: 'productData',
	},
};

/** Blog **/
export const availableBoardArticleSorts = ['createdAt', 'updatedAt', 'articleViews', 'articleLikes', 'articleComments'];

/** STATISTIC **/
export const LOW_STOCK_LIMIT = 5;
export const percentChange = (current: number, previous: number): number | null => {
	if (!previous) return null;
	return Math.round(((current - previous) / previous) * 1000) / 10;
};
