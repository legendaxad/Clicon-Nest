import { Field, ObjectType } from '@nestjs/graphql';
import { ObjectId } from 'mongoose';
import { TotalCounter } from '../member/member';

@ObjectType()
export class Newsletter {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => String)
	newsletterEmail: string;

	@Field(() => String, { nullable: true })
	memberId?: ObjectId;

	@Field(() => Date)
	createdAt: Date;

	/** the welcome coupon, only returned right after subscribing **/
	@Field(() => String, { nullable: true })
	couponCode?: string;
}

@ObjectType()
export class Newsletters {
	@Field(() => [Newsletter])
	list: Newsletter[];

	@Field(() => [TotalCounter], { nullable: true })
	metaCounter: TotalCounter[];
}
