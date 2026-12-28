import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';
import { DatabaseModule } from '../../clicon-api/src/database/database.module';
import ProductSchema from '../../clicon-api/src/schemas/Product.model';
import OrderSchema from '../../clicon-api/src/schemas/Order.model';
import MemberSchema from '../../clicon-api/src/schemas/Member.model';
import CouponSchema from '../../clicon-api/src/schemas/Coupon.model';
import PointHistorySchema from '../../clicon-api/src/schemas/PointHistory.model';
import { PointService } from '../../clicon-api/src/components/point/point.service';
import { CouponService } from '../../clicon-api/src/components/coupon/coupon.service';
import { CliconBatchController } from './clicon-batch.controller';
import { CliconBatchService } from './clicon-batch.service';

@Module({
	imports: [
		ConfigModule.forRoot({ isGlobal: true }),
		DatabaseModule,
		ScheduleModule.forRoot(),
		MongooseModule.forFeature([
			{ name: 'Product', schema: ProductSchema },
			{ name: 'Order', schema: OrderSchema },
			{ name: 'Member', schema: MemberSchema },
			{ name: 'Coupon', schema: CouponSchema },
			{ name: 'PointHistory', schema: PointHistorySchema },
		]),
	],
	controllers: [CliconBatchController],
	providers: [CliconBatchService, PointService, CouponService],
})
export class CliconBatchModule {}
