import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { ObjectId } from 'mongoose';
import { NewsletterService } from './newsletter.service';
import { Newsletter, Newsletters } from '../../libs/dto/newsletter/newsletter';
import { OrdinaryInquiry } from '../../libs/dto/product/product.input';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { MemberType } from '../../libs/enums/member.enum';
import { NewsletterInput } from '../../libs/dto/newsletter/newsletter.input';
import { WithoutGuard } from '../auth/guards/without.guard';
import { AuthMember } from '../auth/decorators/authMember.decorator';
import { Limit } from '../auth/decorators/limit.decorator';

@Resolver()
export class NewsletterResolver {
	constructor(private readonly newsletterService: NewsletterService) {}

	@Limit(5)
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

	// ADMIN
	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Query(() => Newsletters)
	public async getAllNewslettersByAdmin(@Args('input') input: OrdinaryInquiry): Promise<Newsletters> {
		console.log('Query: getAllNewslettersByAdmin');
		return await this.newsletterService.getAllNewslettersByAdmin(input);
	}
}
