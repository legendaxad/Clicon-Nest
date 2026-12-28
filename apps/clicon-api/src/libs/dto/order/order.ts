import { Field, Float, Int, ObjectType } from '@nestjs/graphql';
import { ObjectId } from 'mongoose';
import { OrderStatus, PaymentMethod, PaymentStatus, ShippingMethod } from '../../enums/order.enum';
import { Member, TotalCounter } from '../member/member';

@ObjectType()
export class OrderItemOption {
	@Field(() => String)
	optionGroup: string;

	@Field(() => String)
	optionValue: string;
}

@ObjectType()
export class OrderItem {
	@Field(() => String)
	productId: ObjectId;

	@Field(() => String)
	itemTitle: string;

	@Field(() => String, { nullable: true })
	itemImage?: string;

	@Field(() => String, { nullable: true })
	itemSku?: string;

	@Field(() => Float)
	itemPrice: number;

	@Field(() => Int)
	itemQuantity: number;

	@Field(() => [OrderItemOption])
	itemOptions: OrderItemOption[];
}

@ObjectType()
export class OrderAddress {
	@Field(() => String)
	firstName: string;

	@Field(() => String)
	lastName: string;

	@Field(() => String, { nullable: true })
	companyName?: string;

	@Field(() => String)
	address: string;

	@Field(() => String)
	country: string;

	@Field(() => String, { nullable: true })
	region?: string;

	@Field(() => String)
	city: string;

	@Field(() => String, { nullable: true })
	zipCode?: string;

	@Field(() => String)
	email: string;

	@Field(() => String)
	phone: string;
}

@ObjectType()
export class OrderActivity {
	@Field(() => OrderStatus)
	activityStatus: OrderStatus;

	@Field(() => String)
	activityText: string;

	@Field(() => Date)
	createdAt: Date;
}

@ObjectType()
export class Order {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => String)
	orderCode: string;

	@Field(() => String)
	orderGroupCode: string;

	@Field(() => OrderStatus)
	orderStatus: OrderStatus;

	@Field(() => PaymentMethod)
	paymentMethod: PaymentMethod;

	@Field(() => PaymentStatus)
	paymentStatus: PaymentStatus;

	@Field(() => String, { nullable: true })
	orderPaymentCard?: string;

	@Field(() => Date, { nullable: true })
	paidAt?: Date;

	/** ids at the payment provider: only used on the server **/
	paymentSessionId?: string;
	paymentIntentId?: string;

	@Field(() => [OrderItem])
	orderItems: OrderItem[];

	@Field(() => Float)
	orderSubtotal: number;

	@Field(() => Float)
	orderDiscount: number;

	@Field(() => Float)
	orderShipping: number;

	@Field(() => ShippingMethod, { nullable: true })
	shippingMethod?: ShippingMethod;

	@Field(() => Int, { nullable: true })
	orderPoints?: number;

	@Field(() => Float, { nullable: true })
	orderPointsDiscount?: number;

	@Field(() => Float)
	orderTotal: number;

	@Field(() => String, { nullable: true })
	orderCoupon?: string;

	@Field(() => OrderAddress)
	orderAddress: OrderAddress;

	@Field(() => String, { nullable: true })
	orderNote?: string;

	@Field(() => [OrderActivity])
	orderActivities: OrderActivity[];

	@Field(() => Date, { nullable: true })
	expectedAt?: Date;

	@Field(() => Date, { nullable: true })
	deliveredAt?: Date;

	@Field(() => Date, { nullable: true })
	cancelledAt?: Date;

	@Field(() => String)
	memberId: ObjectId;

	@Field(() => String)
	sellerId: ObjectId;

	@Field(() => Date)
	createdAt: Date;

	@Field(() => Date)
	updatedAt: Date;

	/** from aggregation **/

	@Field(() => Member, { nullable: true })
	sellerData?: Member;

	@Field(() => Member, { nullable: true })
	memberData?: Member;
}

@ObjectType()
export class Orders {
	@Field(() => [Order])
	list: Order[];

	@Field(() => [TotalCounter], { nullable: true })
	metaCounter: TotalCounter[];
}

/** what the buyer sees after checkout and on Track Order: all seller orders of one checkout **/
@ObjectType()
export class OrderGroup {
	@Field(() => String)
	orderGroupCode: string;

	@Field(() => Float)
	groupTotal: number;

	@Field(() => [Order])
	orders: Order[];

	/** where the buyer pays by card; only while the payment is open **/
	@Field(() => String, { nullable: true })
	paymentUrl?: string;

	@Field(() => Date)
	createdAt: Date;
}

/** CART **/

@ObjectType()
export class CartLine {
	@Field(() => String)
	productId: ObjectId;

	@Field(() => String)
	itemTitle: string;

	@Field(() => String, { nullable: true })
	itemImage?: string;

	@Field(() => Float)
	itemPrice: number;

	@Field(() => Float)
	itemRegularPrice: number;

	@Field(() => Int)
	itemQuantity: number;

	@Field(() => Int)
	itemStock: number;

	@Field(() => [OrderItemOption])
	itemOptions: OrderItemOption[];

	@Field(() => String, { nullable: true })
	sellerId?: ObjectId;

	@Field(() => String, { nullable: true })
	sellerName?: string;

	@Field(() => Boolean)
	available: boolean;

	@Field(() => String, { nullable: true })
	problem?: string;
}

@ObjectType()
export class ShippingOption {
	@Field(() => ShippingMethod)
	shippingMethod: ShippingMethod;

	@Field(() => Float)
	shippingFee: number;

	@Field(() => Float, { nullable: true })
	shippingFreeFrom?: number;

	@Field(() => Int)
	shippingDays: number;

	@Field(() => Date)
	expectedAt: Date;
}

@ObjectType()
export class CartSummary {
	@Field(() => [CartLine])
	lines: CartLine[];

	@Field(() => Float)
	subtotal: number;

	@Field(() => Float)
	discount: number;

	@Field(() => Float)
	shipping: number;

	@Field(() => ShippingMethod)
	shippingMethod: ShippingMethod;

	@Field(() => [ShippingOption])
	shippingOptions: ShippingOption[];

	/** the most this buyer could use here, 0 for guests **/
	@Field(() => Int)
	pointsUsable: number;

	@Field(() => Int)
	pointsUsed: number;

	@Field(() => Float)
	pointsDiscount: number;

	@Field(() => Float)
	total: number;

	@Field(() => Int)
	sellerCount: number;

	@Field(() => String, { nullable: true })
	couponCode?: string;

	@Field(() => String, { nullable: true })
	couponProblem?: string;
}

/** the four counters on the buyer dashboard (screen 27) **/
@ObjectType()
export class OrderStats {
	@Field(() => Int)
	totalOrders: number;

	@Field(() => Int)
	pendingOrders: number;

	@Field(() => Int)
	completedOrders: number;

	@Field(() => Int)
	cancelledOrders: number;
}
