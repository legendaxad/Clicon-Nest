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

export enum PaymentStatus {
	UNPAID = 'UNPAID',
	PAID = 'PAID',
	REFUNDED = 'REFUNDED',
}

registerEnumType(PaymentStatus, {
	name: 'PaymentStatus',
});
