import { registerEnumType } from '@nestjs/graphql';

/** the four steps of the Track Order screen, plus cancel **/
export enum OrderStatus {
	PLACED = 'PLACED',
	PACKAGING = 'PACKAGING',
	ON_THE_ROAD = 'ON_THE_ROAD',
	DELIVERED = 'DELIVERED',
	CANCELLED = 'CANCELLED',
}

registerEnumType(OrderStatus, {
	name: 'OrderStatus',
});

export enum PaymentMethod {
	CASH = 'CASH',
	VENMO = 'VENMO',
	PAYPAL = 'PAYPAL',
	AMAZON_PAY = 'AMAZON_PAY',
	CARD = 'CARD',
}

registerEnumType(PaymentMethod, {
	name: 'PaymentMethod',
});

/** PENDING waits for the card payment, FAILED never got one, REFUND_PENDING still has to go back to the buyer **/
export enum PaymentStatus {
	UNPAID = 'UNPAID',
	PENDING = 'PENDING',
	PAID = 'PAID',
	FAILED = 'FAILED',
	REFUND_PENDING = 'REFUND_PENDING',
	REFUNDED = 'REFUNDED',
}

registerEnumType(PaymentStatus, {
	name: 'PaymentStatus',
});

/** sellers, statistics and reviews only see orders that were really placed **/
export const hiddenPaymentStatuses = [PaymentStatus.PENDING, PaymentStatus.FAILED];

export enum ShippingMethod {
	STANDARD = 'STANDARD',
	EXPRESS = 'EXPRESS',
}

registerEnumType(ShippingMethod, {
	name: 'ShippingMethod',
});
