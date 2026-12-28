import { Field, ObjectType } from '@nestjs/graphql';
import { PaymentMethod } from '../../enums/order.enum';

/** what checkout may offer: a method without a connected provider is shown as unavailable, never faked **/
@ObjectType()
export class PaymentOption {
	@Field(() => PaymentMethod)
	paymentMethod: PaymentMethod;

	@Field(() => Boolean)
	paymentAvailable: boolean;
}
