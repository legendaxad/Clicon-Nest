import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Newsletter, Newsletters } from '../../libs/dto/newsletter/newsletter';
import { OrdinaryInquiry } from '../../libs/dto/product/product.input';
import { NewsletterInput } from '../../libs/dto/newsletter/newsletter.input';
import { Message } from '../../libs/enums/common.enum';
import { NEWSLETTER_COUPON } from '../../libs/config';
import { MailService } from '../mail/mail.service';

@Injectable()
export class NewsletterService {
	constructor(
		@InjectModel('Newsletter') private readonly newsletterModel: Model<Newsletter>,
		private mailService: MailService,
	) {}

	public async subscribeNewsletter(input: NewsletterInput): Promise<Newsletter> {
		input.newsletterEmail = input.newsletterEmail.toLowerCase().trim();
		try {
			const result: Newsletter = (await this.newsletterModel.create(input)).toObject();
			await this.mailService.sendCode(
				result.newsletterEmail,
				'Welcome to the Clicon newsletter',
				'Thanks for subscribing!',
				'Here is your welcome coupon. Use it at checkout for 5% off your first order.',
				NEWSLETTER_COUPON,
			);
			result.couponCode = NEWSLETTER_COUPON;
			return result;
		} catch (err) {
			console.log('Error, Service.model:', err instanceof Error ? err.message : err);
			throw new BadRequestException(Message.ALREADY_SUBSCRIBED);
		}
	}

	/** ADMIN **/

	public async getAllNewslettersByAdmin(input: OrdinaryInquiry): Promise<Newsletters> {
		const result = await this.newsletterModel
			.aggregate([
				{ $sort: { createdAt: -1 } },
				{
					$facet: {
						list: [{ $skip: (input.page - 1) * input.limit }, { $limit: input.limit }],
						metaCounter: [{ $count: 'total' }],
					},
				},
			])
			.exec();
		return result[0];
	}
}
