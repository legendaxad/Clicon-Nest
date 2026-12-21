import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LiveResolver } from './live.resolver';
import { LiveService } from './live.service';

@Module({
	imports: [AuthModule],
	providers: [LiveResolver, LiveService],
	exports: [LiveService],
})
export class LiveModule {}
