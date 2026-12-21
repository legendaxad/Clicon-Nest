import { Field, InputType, Int } from '@nestjs/graphql';
import {
	ArrayMaxSize,
	ArrayMinSize,
	IsEmail,
	IsIn,
	IsInt,
	IsMongoId,
	IsNotEmpty,
	IsOptional,
	Length,
	Matches,
	Max,
	Min,
	ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ObjectId } from 'mongoose';
import { OrderStatus, PaymentMethod } from '../../enums/order.enum';
import { Direction } from '../../enums/common.enum';
import { availableOrderSorts } from '../../config';

@InputType()
export class OptionPickInput {
	@IsNotEmpty()
	@Length(1, 20)
	@Field(() => String)
	optionGroup: string;

	@IsNotEmpty()
	@Length(1, 40)
	@Field(() => String)
	optionValue: string;
}

@InputType()
export class OrderItemInput {
	@IsNotEmpty()
	@Field(() => String)
	productId: string;

	@IsNotEmpty()
	@IsInt()
	@Min(1)
	@Max(99)
	@Field(() => Int)
	itemQuantity: number;

	@IsOptional()
	@ArrayMaxSize(4)
	@ValidateNested({ each: true })
	@Type(() => OptionPickInput)
	@Field(() => [OptionPickInput], { nullable: true })
	itemOptions?: OptionPickInput[];
}

@InputType()
export class CartInput {
	@IsNotEmpty()
	@ArrayMinSize(1)
	@ArrayMaxSize(50)
	@ValidateNested({ each: true })
	@Type(() => OrderItemInput)
	@Field(() => [OrderItemInput])
	items: OrderItemInput[];

	@IsOptional()
	@Length(3, 30)
	@Field(() => String, { nullable: true })
	couponCode?: string;
}

@InputType()
export class OrderAddressInput {
	@IsNotEmpty()
	@Length(1, 50)
	@Field(() => String)
	firstName: string;

	@IsNotEmpty()
	@Length(1, 50)
	@Field(() => String)
	lastName: string;

	@IsOptional()
	@Length(1, 100)
	@Field(() => String, { nullable: true })
	companyName?: string;

	@IsNotEmpty()
	@Length(3, 200)
	@Field(() => String)
	address: string;

	@IsNotEmpty()
	@Length(2, 60)
	@Field(() => String)
	country: string;

	@IsOptional()
	@Length(1, 60)
	@Field(() => String, { nullable: true })
	region?: string;

	@IsNotEmpty()
	@Length(1, 60)
	@Field(() => String)
	city: string;

	@IsOptional()
	@Length(2, 12)
	@Field(() => String, { nullable: true })
	zipCode?: string;

	@IsNotEmpty()
	@IsEmail()
	@Field(() => String)
	email: string;

	@IsNotEmpty()
	@Matches(/^[0-9+\-\s()]{7,20}$/, { message: 'phone must be a valid phone number' })
	@Field(() => String)
	phone: string;
}

/** simulated card: checked here, never stored (only the last 4 digits are kept) **/
@InputType()
export class CardInput {
	@IsNotEmpty()
	@Length(2, 60)
	@Field(() => String)
	cardName: string;

	@IsNotEmpty()
	@Matches(/^[0-9\s]{13,23}$/, { message: 'cardNumber must be a card number' })
	@Field(() => String)
	cardNumber: string;

	@IsNotEmpty()
	@Matches(/^(0[1-9]|1[0-2])\/[0-9]{2}$/, { message: 'cardExpiry must look like MM/YY' })
	@Field(() => String)
	cardExpiry: string;

	@IsNotEmpty()
	@Matches(/^[0-9]{3,4}$/, { message: 'cardCvc must be 3 or 4 digits' })
	@Field(() => String)
	cardCvc: string;
}

@InputType()
export class OrderInput {
	@IsNotEmpty()
	@ArrayMinSize(1)
	@ArrayMaxSize(50)
	@ValidateNested({ each: true })
	@Type(() => OrderItemInput)
	@Field(() => [OrderItemInput])
	items: OrderItemInput[];

	@IsOptional()
	@Length(3, 30)
	@Field(() => String, { nullable: true })
	couponCode?: string;

	@IsNotEmpty()
	@Field(() => PaymentMethod)
	paymentMethod: PaymentMethod;

	@IsOptional()
	@ValidateNested()
	@Type(() => CardInput)
	@Field(() => CardInput, { nullable: true })
	card?: CardInput;

	@IsOptional()
	@IsMongoId()
	@Field(() => String, { nullable: true })
	savedCardId?: string;

	@IsNotEmpty()
	@ValidateNested()
	@Type(() => OrderAddressInput)
	@Field(() => OrderAddressInput)
	orderAddress: OrderAddressInput;

	@IsOptional()
	@Length(1, 500)
	@Field(() => String, { nullable: true })
	orderNote?: string;

	memberId?: ObjectId;
}

@InputType()
export class TrackOrderInput {
	@IsNotEmpty()
	@Length(4, 20)
	@Field(() => String)
	orderCode: string;

	@IsNotEmpty()
	@IsEmail()
	@Field(() => String)
	email: string;
}

@InputType()
class OISearch {
	@IsOptional()
	@Field(() => OrderStatus, { nullable: true })
	orderStatus?: OrderStatus;

	@IsOptional()
	@Length(1, 100)
	@Field(() => String, { nullable: true })
	text?: string;
}

@InputType()
export class OrdersInquiry {
	@IsNotEmpty()
	@Min(1)
	@Field(() => Int)
	page: number;

	@IsNotEmpty()
	@Min(1)
	@Max(100)
	@Field(() => Int)
	limit: number;

	@IsOptional()
	@IsIn(availableOrderSorts)
	@Field(() => String, { nullable: true })
	sort?: string;

	@IsOptional()
	@Field(() => Direction, { nullable: true })
	direction?: Direction;

	@IsNotEmpty()
	@ValidateNested()
	@Type(() => OISearch)
	@Field(() => OISearch)
	search: OISearch;
}
