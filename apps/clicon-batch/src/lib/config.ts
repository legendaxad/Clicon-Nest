export const BATCH_DEALS = 'BATCH_DEALS';
export const BATCH_PRODUCT_RANK = 'BATCH_PRODUCT_RANK';
export const BATCH_STALE_ORDERS = 'BATCH_STALE_ORDERS';

/** a seller has this long to start packing a new order, after that the batch cancels it **/
export const STALE_ORDER_HOURS = Number(process.env.STALE_ORDER_HOURS ?? 72);

/** productRank = what the shop "Most Popular" sort uses **/
export const RANK_WEIGHTS = {
	sold: 3,
	likes: 2,
	views: 0.1,
	ratingPerReview: 2,
};
