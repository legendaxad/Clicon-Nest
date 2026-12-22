import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import OrderSchema from '../../schemas/Order.model';
import MemberSchema from '../../schemas/Member.model';
import ProductSchema from '../../schemas/Product.model';
import ReviewSchema from '../../schemas/Review.model';
import InquirySchema from '../../schemas/Inquiry.model';
import FollowSchema from '../../schemas/Follow.model';
import { AuthModule } from '../auth/auth.module';
import { StatisticResolver } from './statistic.resolver';
import { StatisticService } from './statistic.service';

@Module({
	imports: [
		MongooseModule.forFeature([
			{ name: 'Order', schema: OrderSchema },
			{ name: 'Member', schema: MemberSchema },
			{ name: 'Product', schema: ProductSchema },
			{ name: 'Review', schema: ReviewSchema },
			{ name: 'Inquiry', schema: InquirySchema },
			{ name: 'Follow', schema: FollowSchema },
		]),
		AuthModule,
	],
	providers: [StatisticResolver, StatisticService],
})
export class StatisticModule {}
