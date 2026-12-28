import { Module } from '@nestjs/common';
import { ProductModule } from '../product/product.module';
import { PaymentModule } from '../payment/payment.module';
import { AssistantResolver } from './assistant.resolver';
import { AssistantService } from './assistant.service';

@Module({
	imports: [ProductModule, PaymentModule],
	providers: [AssistantResolver, AssistantService],
})
export class AssistantModule {}
