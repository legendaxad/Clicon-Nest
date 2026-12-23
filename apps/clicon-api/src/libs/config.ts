import { ObjectId } from 'bson';
import { v4 as uuidv4 } from 'uuid';
import { CardBrand } from './enums/member.enum';

export const availableMemberSorts = ['createdAt', 'updatedAt', 'memberOrders', 'memberReviews', 'memberSales'];

export const shapeIntoMongoObjectId = (target: any) => {
	return typeof target === 'string' ? new ObjectId(target) : target;
};

/** escapes user text before it goes into a RegExp search **/
export const escapeRegex = (text: string): string => {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

/** IMAGE UPLOADER **/
export const availableUploadTargets = ['member', 'store', 'product', 'category', 'article'];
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

export const SHIPPING_FREE_FROM = 100; // USD, the Figma cart shows "Free"
export const SHIPPING_FEE = 10;
export const DELIVERY_DAYS = 5;
export const DECLINED_TEST_CARD = '4000000000000002';

/** 8 digits like the Figma Track Order (#96459761) **/
export const makeOrderCode = (): string => {
	return String(Math.floor(10000000 + Math.random() * 90000000));
};

export const roundMoney = (value: number): number => Math.round(value * 100) / 100;

/** Luhn check for the simulated card form **/
export const isValidCardNumber = (value: string): boolean => {
	const digits = value.replace(/\s/g, '');
	if (!/^[0-9]{13,19}$/.test(digits)) return false;
	let sum = 0;
	for (let i = 0; i < digits.length; i++) {
		let digit = Number(digits[digits.length - 1 - i]);
		if (i % 2 === 1) {
			digit *= 2;
			if (digit > 9) digit -= 9;
		}
		sum += digit;
	}
	return sum % 10 === 0;
};

/** AGGREGATION **/
/** never sent to other members: password, saved addresses and cards **/
export const memberPrivateFields = {
	memberPassword: 0,
	memberBillingAddress: 0,
	memberShippingAddress: 0,
	memberCards: 0,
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

/** Saved cards **/
export const MAX_SAVED_CARDS = 5;

export const getCardBrand = (cardNumber: string): CardBrand => {
	const digits = cardNumber.replace(/\s/g, '');
	if (/^4/.test(digits)) return CardBrand.VISA;
	if (/^(5[1-5]|2[2-7])/.test(digits)) return CardBrand.MASTERCARD;
	if (/^3[47]/.test(digits)) return CardBrand.AMEX;
	return CardBrand.OTHER;
};

/** card expiry "MM/YY" is still valid until the end of that month **/
export const isCardExpired = (cardExpiry: string): boolean => {
	const [month, year] = cardExpiry.split('/').map((ele) => Number(ele));
	const end = new Date(2000 + year, month, 1);
	return end.getTime() <= Date.now();
};

/** Reviews **/
export const availableReviewSorts = ['createdAt', 'reviewRating'];

export const lookupReviewProduct = {
	$lookup: {
		from: 'products',
		localField: 'productId',
		foreignField: '_id',
		pipeline: [{ $project: { productTitle: 1, productImages: 1, productPrice: 1, productSalePrice: 1 } }],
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
