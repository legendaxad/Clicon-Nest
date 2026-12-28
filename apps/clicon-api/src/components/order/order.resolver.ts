import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { ObjectId } from 'mongoose';
import { OrderService } from './order.service';
import { CartSummary, Order, OrderGroup, OrderStats, Orders } from '../../libs/dto/order/order';
import { CartInput, OrderInput, OrdersInquiry, TrackOrderInput } from '../../libs/dto/order/order.input';
import { OrderUpdate, OrderUpdateByAdmin } from '../../libs/dto/order/order.update';
import { Member } from '../../libs/dto/member/member';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AuthGuard } from '../auth/guards/auth.guard';
import { WithoutGuard } from '../auth/guards/without.guard';
import { AuthMember } from '../auth/decorators/authMember.decorator';
import { MemberType } from '../../libs/enums/member.enum';
import { shapeIntoMongoObjectId } from '../../libs/config';
import { Limit } from '../auth/decorators/limit.decorator';

@Resolver()
export class OrderResolver {
	constructor(private readonly orderService: OrderService) {}

	/** CART & CHECKOUT **/

	@Limit(60)
	@UseGuards(WithoutGuard)
	@Query(() => CartSummary)
	public async getCartSummary(
		@Args('input') input: CartInput,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<CartSummary> {
		console.log('Query: getCartSummary');
		return await this.orderService.getCartSummary(memberId ? shapeIntoMongoObjectId(memberId) : null, input);
	}

	@Limit(10)
	@UseGuards(AuthGuard)
	@Mutation(() => OrderGroup)
	public async createOrder(
		@Args('input') input: OrderInput,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<OrderGroup> {
		console.log('Mutation: createOrder');
		input.memberId = shapeIntoMongoObjectId(memberId);
		return await this.orderService.createOrder(input);
	}

	/** asks the payment provider about a card order; gives the payment page while it is still open **/
	@Limit(20)
	@UseGuards(AuthGuard)
	@Mutation(() => OrderGroup)
	public async confirmPayment(
		@Args('orderGroupCode') orderGroupCode: string,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<OrderGroup> {
		console.log('Mutation: confirmPayment');
		return await this.orderService.confirmPayment(shapeIntoMongoObjectId(memberId), orderGroupCode);
	}

	@Limit(20)
	@Query(() => OrderGroup)
	public async trackOrder(@Args('input') input: TrackOrderInput): Promise<OrderGroup> {
		console.log('Query: trackOrder');
		return await this.orderService.trackOrder(input);
	}

	/** BUYER **/

	@UseGuards(AuthGuard)
	@Query(() => OrderGroup)
	public async getOrderGroup(
		@Args('orderGroupCode') orderGroupCode: string,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<OrderGroup> {
		console.log('Query: getOrderGroup');
		return await this.orderService.getOrderGroup(shapeIntoMongoObjectId(memberId), orderGroupCode);
	}

	@UseGuards(AuthGuard)
	@Query(() => Orders)
	public async getMyOrders(
		@Args('input') input: OrdersInquiry,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Orders> {
		console.log('Query: getMyOrders');
		return await this.orderService.getMyOrders(shapeIntoMongoObjectId(memberId), input);
	}

	@UseGuards(AuthGuard)
	@Query(() => OrderStats)
	public async getMyOrderStats(@AuthMember('_id') memberId: ObjectId): Promise<OrderStats> {
		console.log('Query: getMyOrderStats');
		return await this.orderService.getMyOrderStats(shapeIntoMongoObjectId(memberId));
	}

	@UseGuards(AuthGuard)
	@Query(() => Order)
	public async getOrder(@Args('orderId') input: string, @AuthMember() member: Member): Promise<Order> {
		console.log('Query: getOrder');
		const orderId = shapeIntoMongoObjectId(input);
		return await this.orderService.getOrder(member, orderId);
	}

	@UseGuards(AuthGuard)
	@Mutation(() => Order)
	public async cancelOrder(@Args('orderId') input: string, @AuthMember('_id') memberId: ObjectId): Promise<Order> {
		console.log('Mutation: cancelOrder');
		const orderId = shapeIntoMongoObjectId(input);
		return await this.orderService.cancelOrder(shapeIntoMongoObjectId(memberId), orderId);
	}

	/** SELLER **/

	@Roles(MemberType.SELLER)
	@UseGuards(RolesGuard)
	@Query(() => Orders)
	public async getSellerOrders(
		@Args('input') input: OrdersInquiry,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Orders> {
		console.log('Query: getSellerOrders');
		return await this.orderService.getSellerOrders(shapeIntoMongoObjectId(memberId), input);
	}

	@Roles(MemberType.SELLER)
	@UseGuards(RolesGuard)
	@Mutation(() => Order)
	public async updateOrderBySeller(
		@Args('input') input: OrderUpdate,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Order> {
		console.log('Mutation: updateOrderBySeller');
		input._id = shapeIntoMongoObjectId(input._id);
		return await this.orderService.updateOrderBySeller(shapeIntoMongoObjectId(memberId), input);
	}

	/** ADMIN **/

	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Query(() => Orders)
	public async getAllOrdersByAdmin(@Args('input') input: OrdersInquiry): Promise<Orders> {
		console.log('Query: getAllOrdersByAdmin');
		return await this.orderService.getAllOrdersByAdmin(input);
	}

	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Mutation(() => Order)
	public async updateOrderByAdmin(@Args('input') input: OrderUpdateByAdmin): Promise<Order> {
		console.log('Mutation: updateOrderByAdmin');
		input._id = shapeIntoMongoObjectId(input._id);
		return await this.orderService.updateOrderByAdmin(input);
	}
}
