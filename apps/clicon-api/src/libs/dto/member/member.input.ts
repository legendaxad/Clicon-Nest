import { Field, InputType, Int } from '@nestjs/graphql';
import { Type } from 'class-transformer';
import { IsEmail, IsIn, IsNotEmpty, IsOptional, Length, Matches, Max, Min, ValidateNested } from 'class-validator';
import { AddressType, MemberStatus, MemberType } from '../../enums/member.enum';
import { OrderAddressInput } from '../order/order.input';
import { Direction } from '../../enums/common.enum';
import { availableMemberSorts } from '../../config';

@InputType()
export class MemberInput {
	@IsNotEmpty()
	@Length(2, 50)
	@Field(() => String)
	memberFullName: string;

	@IsNotEmpty()
	@IsEmail()
	@Field(() => String)
	memberEmail: string;

	@IsNotEmpty()
	@Length(8, 30)
	@Field(() => String)
	memberPassword: string;

	/** ADMIN is never allowed through signup **/
	@IsOptional()
	@IsIn([MemberType.USER, MemberType.SELLER])
	@Field(() => MemberType, { nullable: true })
	memberType?: MemberType;

	@IsOptional()
	@Length(2, 40)
	@Field(() => String, { nullable: true })
	memberStoreName?: string;

	memberStatus?: MemberStatus;
}

@InputType()
export class LoginInput {
	@IsNotEmpty()
	@IsEmail()
	@Field(() => String)
	memberEmail: string;

	@IsNotEmpty()
	@Length(8, 30)
	@Field(() => String)
	memberPassword: string;
}

@InputType()
export class ChangePasswordInput {
	@IsNotEmpty()
	@Length(8, 30)
	@Field(() => String)
	currentPassword: string;

	@IsNotEmpty()
	@Length(8, 30)
	@Field(() => String)
	newPassword: string;

	@IsNotEmpty()
	@Length(8, 30)
	@Field(() => String)
	confirmPassword: string;
}

@InputType()
export class ForgotPasswordInput {
	@IsNotEmpty()
	@IsEmail()
	@Field(() => String)
	memberEmail: string;
}

@InputType()
export class ResetPasswordInput {
	@IsNotEmpty()
	@IsEmail()
	@Field(() => String)
	memberEmail: string;

	@IsNotEmpty()
	@Matches(/^[0-9]{6}$/, { message: 'code must be 6 digits' })
	@Field(() => String)
	code: string;

	@IsNotEmpty()
	@Length(8, 30)
	@Field(() => String)
	newPassword: string;

	@IsNotEmpty()
	@Length(8, 30)
	@Field(() => String)
	confirmPassword: string;
}

@InputType()
export class VerifyEmailInput {
	@IsNotEmpty()
	@Matches(/^[0-9]{6}$/, { message: 'code must be 6 digits' })
	@Field(() => String)
	code: string;
}

@InputType()
export class MemberAddressInput {
	@IsNotEmpty()
	@Field(() => AddressType)
	addressType: AddressType;

	@IsNotEmpty()
	@ValidateNested()
	@Type(() => OrderAddressInput)
	@Field(() => OrderAddressInput)
	address: OrderAddressInput;
}

/** a saved card keeps the brand, last 4 digits, name and expiry; the CVC is never asked **/
@InputType()
export class MemberCardInput {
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
}

@InputType()
class MISearch {
	@IsOptional()
	@Field(() => MemberStatus, { nullable: true })
	memberStatus?: MemberStatus;

	@IsOptional()
	@Field(() => MemberType, { nullable: true })
	memberType?: MemberType;

	@IsOptional()
	@Field(() => String, { nullable: true })
	text?: string;
}

@InputType()
export class MembersInquiry {
	@IsNotEmpty()
	@Min(1)
	@Field(() => Int)
	page!: number;

	@IsNotEmpty()
	@Min(1)
	@Max(100)
	@Field(() => Int)
	limit!: number;

	@IsOptional()
	@IsIn(availableMemberSorts)
	@Field(() => String, { nullable: true })
	sort?: string;

	@IsOptional()
	@Field(() => Direction, { nullable: true })
	direction?: Direction;

	@IsNotEmpty()
	@Field(() => MISearch)
	search!: MISearch;
}
