import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import OrderSchema from '../../schemas/Order.model';
import ProductSchema from '../../schemas/Product.model';
import MemberSchema from '../../schemas/Member.model';
import { AuthModule } from '../auth/auth.module';
import { MemberModule } from '../member/member.module';
import { CouponModule } from '../coupon/coupon.module';
import { LiveModule } from '../live/live.module';
import { PaymentModule } from '../payment/payment.module';
import { PointModule } from '../point/point.module';
import { AlertModule } from '../alert/alert.module';
import { NotificationModule } from '../notification/notification.module';
import { OrderController } from './order.controller';
import { OrderResolver } from './order.resolver';
import { OrderService } from './order.service';

@Module({
	imports: [
		MongooseModule.forFeature([
			{ name: 'Order', schema: OrderSchema },
			{ name: 'Product', schema: ProductSchema },
			{ name: 'Member', schema: MemberSchema },
		]),
		AuthModule,
		MemberModule,
		CouponModule,
		LiveModule,
		PaymentModule,
		PointModule,
		AlertModule,
		NotificationModule,
	],
	controllers: [OrderController],
	providers: [OrderResolver, OrderService],
	exports: [OrderService],
})
export class OrderModule {}
