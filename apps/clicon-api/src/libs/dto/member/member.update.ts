import { Field, InputType } from '@nestjs/graphql';
import { IsNotEmpty, IsOptional, Length } from 'class-validator';
import { MemberStatus, MemberType } from '../../enums/member.enum';
import { ObjectId } from 'mongoose';

/** member updates own profile: no type, status or password here **/
@InputType()
export class MemberUpdate {
	@IsOptional()
	@Length(2, 50)
	@Field(() => String, { nullable: true })
	memberFullName?: string;

	@IsOptional()
	@Length(5, 20)
	@Field(() => String, { nullable: true })
	memberPhone?: string;

	@IsOptional()
	@Field(() => String, { nullable: true })
	memberImage?: string;

	@IsOptional()
	@Length(0, 500)
	@Field(() => String, { nullable: true })
	memberDesc?: string;

	@IsOptional()
	@Length(2, 40)
	@Field(() => String, { nullable: true })
	memberStoreName?: string;

	@IsOptional()
	@Field(() => String, { nullable: true })
	memberStoreLogo?: string;

	@IsOptional()
	@Length(0, 500)
	@Field(() => String, { nullable: true })
	memberStoreDesc?: string;
}

/** super admin approves sellers, blocks members or changes roles **/
@InputType()
export class MemberUpdateByAdmin {
	@IsNotEmpty()
	@Field(() => String)
	_id: ObjectId;

	@IsOptional()
	@Field(() => MemberType, { nullable: true })
	memberType?: MemberType;

	@IsOptional()
	@Field(() => MemberStatus, { nullable: true })
	memberStatus?: MemberStatus;

	approvedAt?: Date;

	deletedAt?: Date;
}
