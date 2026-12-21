import { Field, InputType } from '@nestjs/graphql';
import { IsNotEmpty, IsOptional, Length } from 'class-validator';
import { ObjectId } from 'mongoose';
import { OrderStatus, PaymentStatus } from '../../enums/order.enum';

/** seller moves an order one step forward, or cancels it before it leaves **/
@InputType()
export class OrderUpdate {
	@IsNotEmpty()
	@Field(() => String)
	_id: ObjectId;

	@IsNotEmpty()
	@Field(() => OrderStatus)
	orderStatus: OrderStatus;

	@IsOptional()
	@Length(1, 200)
	@Field(() => String, { nullable: true })
	activityText?: string;
}

@InputType()
export class OrderUpdateByAdmin {
	@IsNotEmpty()
	@Field(() => String)
	_id: ObjectId;

	@IsOptional()
	@Field(() => OrderStatus, { nullable: true })
	orderStatus?: OrderStatus;

	@IsOptional()
	@Field(() => PaymentStatus, { nullable: true })
	paymentStatus?: PaymentStatus;

	@IsOptional()
	@Length(1, 200)
	@Field(() => String, { nullable: true })
	activityText?: string;
}
