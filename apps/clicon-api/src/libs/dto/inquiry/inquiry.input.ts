import { Field, InputType, Int } from '@nestjs/graphql';
import { IsEmail, IsNotEmpty, IsOptional, Length, Max, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ObjectId } from 'mongoose';
import { InquiryStatus } from '../../enums/inquiry.enum';

@InputType()
export class InquiryInput {
	@IsNotEmpty()
	@Length(2, 50)
	@Field(() => String)
	inquiryName: string;

	@IsNotEmpty()
	@IsEmail()
	@Field(() => String)
	inquiryEmail: string;

	@IsNotEmpty()
	@Length(3, 100)
	@Field(() => String)
	inquirySubject: string;

	@IsNotEmpty()
	@Length(10, 2000)
	@Field(() => String)
	inquiryMessage: string;

	memberId?: ObjectId;
}

@InputType()
class AIISearch {
	@IsOptional()
	@Field(() => InquiryStatus, { nullable: true })
	inquiryStatus?: InquiryStatus;
}

@InputType()
export class AllInquiriesInquiry {
	@IsNotEmpty()
	@Min(1)
	@Field(() => Int)
	page: number;

	@IsNotEmpty()
	@Min(1)
	@Max(100)
	@Field(() => Int)
	limit: number;

	@IsNotEmpty()
	@ValidateNested()
	@Type(() => AIISearch)
	@Field(() => AIISearch)
	search: AIISearch;
}

@InputType()
export class InquiryUpdateByAdmin {
	@IsNotEmpty()
	@Field(() => String)
	_id: ObjectId;

	@IsNotEmpty()
	@Field(() => InquiryStatus)
	inquiryStatus: InquiryStatus;
}
