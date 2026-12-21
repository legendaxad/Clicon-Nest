import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';
import { DatabaseModule } from '../../clicon-api/src/database/database.module';
import ProductSchema from '../../clicon-api/src/schemas/Product.model';
import OrderSchema from '../../clicon-api/src/schemas/Order.model';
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
		]),
	],
	controllers: [CliconBatchController],
	providers: [CliconBatchService],
})
export class CliconBatchModule {}
