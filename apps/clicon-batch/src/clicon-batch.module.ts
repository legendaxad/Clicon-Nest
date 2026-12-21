import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { CliconBatchController } from './clicon-batch.controller';
import { CliconBatchService } from './clicon-batch.service';

@Module({
	imports: [ConfigModule.forRoot({ isGlobal: true }), ScheduleModule.forRoot()],
	controllers: [CliconBatchController],
	providers: [CliconBatchService],
})
export class CliconBatchModule {}
