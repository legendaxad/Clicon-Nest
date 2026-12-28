import { Field, ObjectType } from '@nestjs/graphql';
import { Product } from '../product/product';

@ObjectType()
export class AssistantStatus {
	/** false until ANTHROPIC_API_KEY is set on the server **/
	@Field(() => Boolean)
	enabled: boolean;
}

@ObjectType()
export class AssistantAnswer {
	@Field(() => String)
	reply: string;

	/** the products the assistant points at, read from the database **/
	@Field(() => [Product])
	products: Product[];
}
