import { Query, Resolver } from '@nestjs/graphql';
import { PaymentService } from './payment.service';
import { PaymentOption } from '../../libs/dto/payment/payment';

@Resolver()
export class PaymentResolver {
	constructor(private readonly paymentService: PaymentService) {}

	@Query(() => [PaymentOption])
	public getPaymentOptions(): PaymentOption[] {
		console.log('Query: getPaymentOptions');
		return this.paymentService.getPaymentOptions();
	}
}
