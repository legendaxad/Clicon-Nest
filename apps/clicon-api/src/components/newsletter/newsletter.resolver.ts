import { Args, Mutation, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { ObjectId } from 'mongoose';
import { NewsletterService } from './newsletter.service';
import { Newsletter } from '../../libs/dto/newsletter/newsletter';
import { NewsletterInput } from '../../libs/dto/newsletter/newsletter.input';
import { WithoutGuard } from '../auth/guards/without.guard';
import { AuthMember } from '../auth/decorators/authMember.decorator';

@Resolver()
export class NewsletterResolver {
	constructor(private readonly newsletterService: NewsletterService) {}

	@UseGuards(WithoutGuard)
	@Mutation(() => Newsletter)
	public async subscribeNewsletter(
		@Args('input') input: NewsletterInput,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Newsletter> {
		console.log('Mutation: subscribeNewsletter');
		if (memberId) input.memberId = memberId;
		return await this.newsletterService.subscribeNewsletter(input);
	}
}
