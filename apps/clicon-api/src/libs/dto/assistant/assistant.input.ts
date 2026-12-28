import { Field, InputType } from '@nestjs/graphql';
import {
	ArrayMaxSize,
	ArrayMinSize,
	IsIn,
	IsMongoId,
	IsNotEmpty,
	IsOptional,
	Length,
	ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

@InputType()
export class AssistantMessageInput {
	@IsIn(['user', 'assistant'])
	@Field(() => String)
	role: 'user' | 'assistant';

	@IsNotEmpty()
	@Length(1, 4000)
	@Field(() => String)
	content: string;
}

@InputType()
export class AssistantInput {
	/** the chat so far; the last message is the question **/
	@ArrayMinSize(1)
	@ArrayMaxSize(12)
	@ValidateNested({ each: true })
	@Type(() => AssistantMessageInput)
	@Field(() => [AssistantMessageInput])
	messages: AssistantMessageInput[];

	/** the product page the shopper is on **/
	@IsOptional()
	@IsMongoId()
	@Field(() => String, { nullable: true })
	productId?: string;
}
