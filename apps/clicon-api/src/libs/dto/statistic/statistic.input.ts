import { Field, InputType, Int } from '@nestjs/graphql';
import { IsInt, Max, Min } from 'class-validator';

@InputType()
export class StatisticInput {
	@IsInt()
	@Min(7)
	@Max(365)
	@Field(() => Int)
	days: number;
}
