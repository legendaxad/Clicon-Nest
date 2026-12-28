import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import MemberSchema from '../../schemas/Member.model';
import PointHistorySchema from '../../schemas/PointHistory.model';
import { AuthModule } from '../auth/auth.module';
import { PointResolver } from './point.resolver';
import { PointService } from './point.service';

@Module({
	imports: [
		MongooseModule.forFeature([
			{ name: 'Member', schema: MemberSchema },
			{ name: 'PointHistory', schema: PointHistorySchema },
		]),
		AuthModule,
	],
	providers: [PointResolver, PointService],
	exports: [PointService],
})
export class PointModule {}
