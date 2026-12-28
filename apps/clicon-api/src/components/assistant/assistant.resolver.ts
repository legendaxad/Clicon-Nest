import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { AssistantService } from './assistant.service';
import { AssistantAnswer, AssistantStatus } from '../../libs/dto/assistant/assistant';
import { AssistantInput } from '../../libs/dto/assistant/assistant.input';
import { Limit } from '../auth/decorators/limit.decorator';

@Resolver()
export class AssistantResolver {
	constructor(private readonly assistantService: AssistantService) {}

	@Query(() => AssistantStatus)
	public getAssistantStatus(): AssistantStatus {
		console.log('Query: getAssistantStatus');
		return this.assistantService.getAssistantStatus();
	}

	@Limit(10)
	@Mutation(() => AssistantAnswer)
	public async askAssistant(@Args('input') input: AssistantInput): Promise<AssistantAnswer> {
		console.log('Mutation: askAssistant');
		return await this.assistantService.askAssistant(input);
	}
}
