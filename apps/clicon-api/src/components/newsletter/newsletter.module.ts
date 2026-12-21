import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import NewsletterSchema from '../../schemas/Newsletter.model';
import { NewsletterResolver } from './newsletter.resolver';
import { NewsletterService } from './newsletter.service';
import { MailModule } from '../mail/mail.module';
import { AuthModule } from '../auth/auth.module';

@Module({
	imports: [MongooseModule.forFeature([{ name: 'Newsletter', schema: NewsletterSchema }]), AuthModule, MailModule],
	providers: [NewsletterResolver, NewsletterService],
})
export class NewsletterModule {}
