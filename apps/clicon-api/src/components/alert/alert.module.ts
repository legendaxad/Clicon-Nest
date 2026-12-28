import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import AlertSchema from '../../schemas/Alert.model';
import ProductSchema from '../../schemas/Product.model';
import MemberSchema from '../../schemas/Member.model';
import { AuthModule } from '../auth/auth.module';
import { MailModule } from '../mail/mail.module';
import { NotificationModule } from '../notification/notification.module';
import { AlertResolver } from './alert.resolver';
import { AlertService } from './alert.service';

@Module({
	imports: [
		MongooseModule.forFeature([
			{ name: 'Alert', schema: AlertSchema },
			{ name: 'Product', schema: ProductSchema },
			{ name: 'Member', schema: MemberSchema },
		]),
		AuthModule,
		MailModule,
		NotificationModule,
	],
	providers: [AlertResolver, AlertService],
	exports: [AlertService],
})
export class AlertModule {}
