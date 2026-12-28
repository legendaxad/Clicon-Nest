import { Field, Float, Int, ObjectType } from '@nestjs/graphql';
import { OrderStatus, PaymentStatus } from '../../enums/order.enum';

@ObjectType()
export class StatPoint {
	@Field(() => String)
	date: string;

	@Field(() => Float)
	revenue: number;

	@Field(() => Int)
	orders: number;
}

@ObjectType()
export class StatCount {
	@Field(() => String)
	key: string;

	@Field(() => Int)
	count: number;

	@Field(() => Float, { nullable: true })
	amount?: number;
}

@ObjectType()
export class TopProduct {
	@Field(() => String)
	_id: string;

	@Field(() => String)
	productTitle: string;

	@Field(() => String, { nullable: true })
	productImage?: string;

	@Field(() => Int)
	sold: number;

	@Field(() => Float)
	revenue: number;
}

@ObjectType()
export class TopSeller {
	@Field(() => String)
	_id: string;

	@Field(() => String)
	memberStoreName: string;

	@Field(() => String, { nullable: true })
	memberImage?: string;

	@Field(() => Int)
	orders: number;

	@Field(() => Float)
	revenue: number;
}

@ObjectType()
export class LowStockProduct {
	@Field(() => String)
	_id: string;

	@Field(() => String)
	productTitle: string;

	@Field(() => String, { nullable: true })
	productImage?: string;

	@Field(() => Int)
	productStock: number;
}

@ObjectType()
export class TopCustomer {
	@Field(() => String)
	_id: string;

	@Field(() => String)
	memberFullName: string;

	@Field(() => String, { nullable: true })
	memberImage?: string;

	@Field(() => Int)
	orders: number;

	@Field(() => Float)
	revenue: number;
}

@ObjectType()
export class RecentOrder {
	@Field(() => String)
	_id: string;

	@Field(() => String)
	orderCode: string;

	@Field(() => OrderStatus)
	orderStatus: OrderStatus;

	@Field(() => PaymentStatus)
	paymentStatus: PaymentStatus;

	@Field(() => String)
	buyerName: string;

	@Field(() => Int)
	items: number;

	@Field(() => Float)
	orderTotal: number;

	@Field(() => Date)
	createdAt: Date;
}

/** one object for the admin and the seller dashboards; admin only fields stay null for sellers **/
@ObjectType()
export class DashboardStats {
	@Field(() => Int)
	days: number;

	@Field(() => Float)
	revenue: number;

	@Field(() => Float, { nullable: true })
	revenueChange?: number;

	@Field(() => Int)
	orders: number;

	@Field(() => Float, { nullable: true })
	ordersChange?: number;

	@Field(() => Float)
	averageOrder: number;

	@Field(() => Int)
	products: number;

	@Field(() => Int)
	lowStockProducts: number;

	@Field(() => Int)
	reviews: number;

	@Field(() => Float)
	averageRating: number;

	@Field(() => Int, { nullable: true })
	buyers?: number;

	@Field(() => Int, { nullable: true })
	newBuyers?: number;

	@Field(() => Int, { nullable: true })
	sellers?: number;

	@Field(() => Int, { nullable: true })
	pendingSellers?: number;

	@Field(() => Int, { nullable: true })
	newInquiries?: number;

	@Field(() => Int, { nullable: true })
	notRepliedReviews?: number;

	@Field(() => Int, { nullable: true })
	followers?: number;

	@Field(() => Int, { nullable: true })
	newFollowers?: number;

	@Field(() => [StatPoint])
	daily: StatPoint[];

	@Field(() => [StatCount])
	statusCounts: StatCount[];

	@Field(() => [StatCount])
	paymentCounts: StatCount[];

	@Field(() => [StatCount])
	categoryShare: StatCount[];

	@Field(() => [TopProduct])
	topProducts: TopProduct[];

	@Field(() => [TopSeller], { nullable: true })
	topSellers?: TopSeller[];

	/** buyers with an order in this period, and the share of them (percent) that ordered more than once ever **/
	@Field(() => Int)
	customers: number;

	@Field(() => Float)
	returningCustomers: number;

	@Field(() => [TopCustomer])
	topCustomers: TopCustomer[];

	@Field(() => [RecentOrder])
	recentOrders: RecentOrder[];

	@Field(() => Int)
	outOfStockProducts: number;

	@Field(() => [LowStockProduct])
	lowStockList: LowStockProduct[];
}
