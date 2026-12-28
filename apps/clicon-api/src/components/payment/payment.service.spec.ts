import Stripe from 'stripe';
import { PaymentService } from './payment.service';
import { PaymentMethod } from '../../libs/enums/order.enum';
import { Message } from '../../libs/enums/common.enum';

const makeService = (env: Record<string, string> = {}) => new PaymentService({ get: (key: string) => env[key] } as any);
const withKeys = { STRIPE_SECRET_KEY: 'sk_test_1', STRIPE_WEBHOOK_SECRET: 'whsec_1' };

describe('PaymentService', () => {
	it('offers only cash while no provider is connected', () => {
		const service = makeService();
		const open = service.getPaymentOptions().filter((ele) => ele.paymentAvailable);

		expect(open.map((ele) => ele.paymentMethod)).toEqual([PaymentMethod.CASH]);
		expect(() => service.checkMethod(PaymentMethod.CARD)).toThrow(Message.PAYMENT_NOT_AVAILABLE);
	});

	it('opens card payment with a key, but not the methods without a provider', () => {
		const service = makeService(withKeys);

		expect(() => service.checkMethod(PaymentMethod.CARD)).not.toThrow();
		expect(() => service.checkMethod(PaymentMethod.PAYPAL)).toThrow(Message.PAYMENT_NOT_AVAILABLE);
	});

	describe('webhook', () => {
		const payload = JSON.stringify({
			id: 'evt_1',
			object: 'event',
			type: 'checkout.session.completed',
			data: { object: { id: 'cs_1' } },
		});
		const sign = (secret: string) => new Stripe('sk_test_1').webhooks.generateTestHeaderString({ payload, secret });

		it('reads an event that the provider signed', () => {
			const event = makeService(withKeys).readWebhook(Buffer.from(payload), sign('whsec_1'));

			expect(event).toEqual({ type: 'checkout.session.completed', sessionId: 'cs_1' });
		});

		it.each([
			['signed with another secret', () => sign('whsec_2')],
			['without a signature', () => ''],
		])('refuses an event %s', (_name, header) => {
			expect(() => makeService(withKeys).readWebhook(Buffer.from(payload), header())).toThrow();
		});

		it('refuses an event that was changed on the way', () => {
			const changed = Buffer.from(payload.replace('cs_1', 'cs_2'));

			expect(() => makeService(withKeys).readWebhook(changed, sign('whsec_1'))).toThrow();
		});
	});
});
