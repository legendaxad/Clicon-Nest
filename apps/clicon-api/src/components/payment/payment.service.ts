import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { PaymentOption } from '../../libs/dto/payment/payment';
import { MemberCard } from '../../libs/dto/member/member';
import { PaymentMethod } from '../../libs/enums/order.enum';
import { Message } from '../../libs/enums/common.enum';
import { getCardBrand, PAYMENT_CURRENCY, PAYMENT_SESSION_MINUTES } from '../../libs/config';

export interface PaymentSessionInput {
	orderGroupCode: string;
	amount: number;
	itemTitles: string[];
	email: string;
	customerId?: string;
}

export interface PaymentSession {
	sessionId: string;
	paymentUrl?: string;
	isPaid: boolean;
	isOpen: boolean;
	amount: number;
	currency: string;
	paymentIntentId?: string;
	cardLast4?: string;
}

/**
 * The only file that talks to the payment provider (Stripe Checkout).
 * The buyer types the card on Stripe's own page, so card numbers never reach this server.
 * Without STRIPE_SECRET_KEY card payment is switched off and checkout offers cash only.
 */
@Injectable()
export class PaymentService {
	private readonly logger = new Logger('PaymentService');
	private readonly stripe: Stripe | null;
	private readonly webUrl: string;

	constructor(private config: ConfigService) {
		const secretKey = this.config.get<string>('STRIPE_SECRET_KEY');
		const apiHost = this.config.get<string>('STRIPE_API_HOST'); // only for tests against stripe-mock
		this.webUrl = (this.config.get<string>('WEB_URL') ?? 'http://localhost:3000').replace(/\/$/, '');
		this.stripe = secretKey
			? new Stripe(secretKey, {
					maxNetworkRetries: 2,
					timeout: 15000,
					...(apiHost ? { host: apiHost.split(':')[0], port: apiHost.split(':')[1], protocol: 'http' as const } : {}),
				})
			: null;
	}

	public isCardReady(): boolean {
		return !!this.stripe;
	}

	public getPaymentOptions(): PaymentOption[] {
		return Object.values(PaymentMethod).map((ele) => ({
			paymentMethod: ele,
			paymentAvailable: ele === PaymentMethod.CASH || (ele === PaymentMethod.CARD && this.isCardReady()),
		}));
	}

	public checkMethod(paymentMethod: PaymentMethod): void {
		const option = this.getPaymentOptions().find((ele) => ele.paymentMethod === paymentMethod);
		if (!option?.paymentAvailable) throw new BadRequestException(Message.PAYMENT_NOT_AVAILABLE);
	}

	/** CHECKOUT **/

	/** the group code is the idempotency key: a repeated request opens the same payment, not a second one **/
	public async createSession(input: PaymentSessionInput): Promise<PaymentSession> {
		const { orderGroupCode, amount, itemTitles, email, customerId } = input;
		const returnUrl = `${this.webUrl}/checkout/success?order=${orderGroupCode}`;
		const session = await this.getStripe().checkout.sessions.create(
			{
				mode: 'payment',
				allowed_payment_method_types: ['card'],
				adaptive_pricing: { enabled: false }, // the buyer pays exactly the USD total of the order
				line_items: [
					{
						quantity: 1,
						price_data: {
							currency: PAYMENT_CURRENCY,
							unit_amount: toCents(amount),
							product_data: {
								name: `Clicon order #${orderGroupCode}`,
								description: itemTitles.join(', ').slice(0, 480),
							},
						},
					},
				],
				...(customerId
					? { customer: customerId, saved_payment_method_options: { payment_method_save: 'enabled' as const } }
					: { customer_email: email }),
				client_reference_id: orderGroupCode,
				metadata: { orderGroupCode },
				payment_intent_data: { metadata: { orderGroupCode } },
				expires_at: Math.floor(Date.now() / 1000) + PAYMENT_SESSION_MINUTES * 60,
				success_url: returnUrl,
				cancel_url: `${returnUrl}&payment=stopped`,
			},
			{ idempotencyKey: `session-${orderGroupCode}` },
		);
		return this.toSession(session);
	}

	public async getSession(sessionId: string): Promise<PaymentSession> {
		const session = await this.getStripe().checkout.sessions.retrieve(sessionId, {
			expand: ['payment_intent.latest_charge'],
		});
		return this.toSession(session);
	}

	/** false: the buyer finished paying in the meantime, so the session can not be closed anymore **/
	public async expireSession(sessionId: string): Promise<boolean> {
		const session = await this.getSession(sessionId);
		if (session.isPaid) return false;
		if (!session.isOpen) return true;
		try {
			await this.getStripe().checkout.sessions.expire(sessionId);
			return true;
		} catch (err) {
			this.logger.warn(`Session ${sessionId} could not be closed: ${getErrorText(err)}`);
			return false;
		}
	}

	/** refundKey makes sure one order is refunded once, however often this is called **/
	public async refund(paymentIntentId: string, amount: number, refundKey: string): Promise<boolean> {
		try {
			const refund = await this.getStripe().refunds.create(
				{ payment_intent: paymentIntentId, amount: toCents(amount) },
				{ idempotencyKey: `refund-${refundKey}` },
			);
			return refund.status !== 'failed' && refund.status !== 'canceled';
		} catch (err) {
			this.logger.error(`Refund of ${refundKey} failed: ${getErrorText(err)}`);
			return false;
		}
	}

	/** throws when the signature is wrong, so nobody else can report a payment **/
	public readWebhook(rawBody: Buffer, signature: string): { type: string; sessionId?: string } {
		const secret = this.config.get<string>('STRIPE_WEBHOOK_SECRET');
		if (!secret) throw new BadRequestException(Message.PAYMENT_NOT_AVAILABLE);
		const event = this.getStripe().webhooks.constructEvent(rawBody, signature, secret);
		const isSession = event.type.startsWith('checkout.session.');
		return { type: event.type, sessionId: isSession ? (event.data.object as Stripe.Checkout.Session).id : undefined };
	}

	/** SAVED CARDS: kept by the provider, we only show brand, last 4 digits and expiry **/

	public async createCustomer(memberId: string, email: string, name: string): Promise<string> {
		const customer = await this.getStripe().customers.create(
			{ email, name, metadata: { memberId } },
			{ idempotencyKey: `customer-${memberId}` },
		);
		return customer.id;
	}

	public async getCards(customerId: string): Promise<MemberCard[]> {
		const result = await this.getStripe().customers.listPaymentMethods(customerId, { type: 'card', limit: 20 });
		return result.data
			.filter((ele) => !!ele.card)
			.map((ele) => ({
				_id: ele.id as any,
				cardBrand: getCardBrand(ele.card.brand),
				cardLast4: ele.card.last4,
				cardName: ele.billing_details?.name ?? '',
				cardExpiry: `${String(ele.card.exp_month).padStart(2, '0')}/${String(ele.card.exp_year).slice(-2)}`,
				createdAt: new Date(ele.created * 1000),
			}));
	}

	/** the card must belong to this customer **/
	public async removeCard(customerId: string, cardId: string): Promise<void> {
		const card = await this.getStripe().paymentMethods.retrieve(cardId);
		const owner = typeof card.customer === 'string' ? card.customer : card.customer?.id;
		if (owner !== customerId) throw new BadRequestException(Message.NO_DATA_FOUND);
		await this.getStripe().paymentMethods.detach(cardId);
	}

	private getStripe(): Stripe {
		if (!this.stripe) throw new BadRequestException(Message.PAYMENT_NOT_AVAILABLE);
		return this.stripe;
	}

	private toSession(session: Stripe.Checkout.Session): PaymentSession {
		const intent = session.payment_intent;
		const charge = intent && typeof intent !== 'string' ? intent.latest_charge : null;
		return {
			sessionId: session.id,
			paymentUrl: session.url ?? undefined,
			isPaid: session.payment_status === 'paid',
			isOpen: session.status === 'open',
			amount: (session.amount_total ?? 0) / 100,
			currency: session.currency ?? '',
			paymentIntentId: typeof intent === 'string' ? intent : intent?.id,
			cardLast4: charge && typeof charge !== 'string' ? charge.payment_method_details?.card?.last4 : undefined,
		};
	}
}

const toCents = (amount: number): number => Math.round(amount * 100);
const getErrorText = (err: unknown): string => (err instanceof Error ? err.message : String(err));
