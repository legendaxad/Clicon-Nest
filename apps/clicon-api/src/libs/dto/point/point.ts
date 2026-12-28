import { Field, Float, Int, ObjectType } from '@nestjs/graphql';
import { ObjectId } from 'mongoose';
import { PointType } from '../../enums/point.enum';
import { TotalCounter } from '../member/member';

@ObjectType()
export class PointHistory {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => PointType)
	pointType: PointType;

	@Field(() => Int)
	pointAmount: number;

	@Field(() => String)
	orderId: ObjectId;

	@Field(() => String)
	orderCode: string;

	memberId: ObjectId;

	@Field(() => Date)
	createdAt: Date;
}

@ObjectType()
export class MyPoints {
	@Field(() => Int)
	memberPoints: number;

	/** what the balance is worth in USD **/
	@Field(() => Float)
	pointsValue: number;

	@Field(() => [PointHistory])
	list: PointHistory[];

	@Field(() => [TotalCounter], { nullable: true })
	metaCounter: TotalCounter[];
}
