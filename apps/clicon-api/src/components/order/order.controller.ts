import { BadRequestException, Controller, Headers, HttpCode, Post, RawBodyRequest, Req } from '@nestjs/common';
import { Request } from 'express';
import { OrderService } from './order.service';
import { PaymentService } from '../payment/payment.service';
import { Message } from '../../libs/enums/common.enum';

/** the payment provider calls this when a card payment is finished or its time is over **/
@Controller('payment')
export class OrderController {
	constructor(
		private readonly orderService: OrderService,
		private readonly paymentService: PaymentService,
	) {}

	@Post('webhook')
	@HttpCode(200)
	public async paymentWebhook(
		@Req() req: RawBodyRequest<Request>,
		@Headers('stripe-signature') signature: string,
	): Promise<{ received: boolean }> {
		let event: { type: string; sessionId?: string };
		try {
			event = this.paymentService.readWebhook(req.rawBody, signature ?? '');
		} catch (err) {
			console.log('Error, paymentWebhook:', err instanceof Error ? err.message : err);
			throw new BadRequestException(Message.BAD_REQUEST);
		}
		console.log('POST: paymentWebhook', event.type);
		// the event only says "look again": the result is always read from the provider
		if (event.sessionId) await this.orderService.settlePaymentSession(event.sessionId);

		return { received: true };
	}
}
