import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';
import { AssistantAnswer, AssistantStatus } from '../../libs/dto/assistant/assistant';
import { AssistantInput } from '../../libs/dto/assistant/assistant.input';
import { Product } from '../../libs/dto/product/product';
import { ProductsInquiry } from '../../libs/dto/product/product.input';
import { Direction, Message } from '../../libs/enums/common.enum';
import {
	ASSISTANT_DAILY_LIMIT,
	ASSISTANT_MAX_STEPS,
	POINTS_FOR_ONE_DOLLAR,
	POINTS_PER_DOLLAR_SPENT,
	shippingMethods,
} from '../../libs/config';
import { T } from '../../libs/types/common';
import { ProductService } from '../product/product.service';
import { PaymentService } from '../payment/payment.service';
import { ASSISTANT_PROMPT, assistantTools } from './assistant.tools';

type MessageParam = Anthropic.Beta.Messages.BetaMessageParam;

const sorts: T = {
	popular: { sort: 'productRank', direction: Direction.DESC },
	price_low: { sort: 'productFinalPrice', direction: Direction.ASC },
	price_high: { sort: 'productFinalPrice', direction: Direction.DESC },
	rating: { sort: 'productRating', direction: Direction.DESC },
	newest: { sort: 'createdAt', direction: Direction.DESC },
};

/** how much the model thinks before it answers: more is slower and costs more **/
const assistantEfforts = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
type AssistantEffort = (typeof assistantEfforts)[number];

/**
 * Answers shopping questions with Claude. The model never sees the database: it asks for products through
 * the tools below, which only read what every visitor can see on the website.
 * Without ANTHROPIC_API_KEY the assistant is off, and the website says so.
 */
@Injectable()
export class AssistantService {
	private readonly logger = new Logger('AssistantService');
	private readonly client: Anthropic | null;
	private readonly model: string;
	private readonly effort: AssistantEffort;
	private usedToday = { day: '', count: 0 };

	constructor(
		private config: ConfigService,
		private productService: ProductService,
		private paymentService: PaymentService,
	) {
		const apiKey = this.config.get<string>('ANTHROPIC_API_KEY');
		this.model = this.config.get<string>('AI_ASSISTANT_MODEL') || 'claude-opus-5-5';
		const effort = this.config.get<string>('AI_ASSISTANT_EFFORT') as AssistantEffort;
		this.effort = assistantEfforts.includes(effort) ? effort : 'low';
		this.client = apiKey ? new Anthropic({ apiKey: apiKey, timeout: 60000, maxRetries: 1 }) : null;
	}

	public getAssistantStatus(): AssistantStatus {
		return { enabled: !!this.client };
	}

	public async askAssistant(input: AssistantInput): Promise<AssistantAnswer> {
		if (!this.client) throw new BadRequestException(Message.ASSISTANT_OFF);
		if (input.messages[input.messages.length - 1].role !== 'user') throw new BadRequestException(Message.BAD_REQUEST);
		this.countRequest();

		try {
			return await this.runConversation(input);
		} catch (err) {
			if (err instanceof BadRequestException) throw err;
			this.logger.error(err instanceof Error ? err.message : err);
			throw new BadRequestException(Message.ASSISTANT_BUSY);
		}
	}

	private async runConversation(input: AssistantInput): Promise<AssistantAnswer> {
		// the first message must come from the shopper, also when the website sent only the end of a long chat
		const start = input.messages.findIndex((ele) => ele.role === 'user');
		const messages: MessageParam[] = input.messages
			.slice(start)
			.map((ele) => ({ role: ele.role, content: ele.content }));
		if (input.productId) {
			const question = messages[messages.length - 1];
			question.content = `${question.content}\n\n(The shopper is on the page of the product with id ${input.productId}.)`;
		}

		let shownIds: string[] = [];
		for (let step = 0; step < ASSISTANT_MAX_STEPS; step++) {
			const response = await this.client.beta.messages.create({
				model: this.model,
				max_tokens: 8000,
				system: ASSISTANT_PROMPT,
				tools: assistantTools,
				messages: messages,
				output_config: { effort: this.effort },
				cache_control: { type: 'ephemeral' },
				// a question the safety check stops by mistake is answered by another model in the same call
				betas: ['server-side-fallback-2026-07-01'],
				fallbacks: 'default',
			});

			if (response.stop_reason === 'refusal') return { reply: Message.ASSISTANT_REFUSED, products: [] };
			if (response.stop_reason !== 'tool_use') {
				const reply = response.content
					.map((ele) => (ele.type === 'text' ? ele.text : ''))
					.join('')
					.trim();
				if (!reply) throw new Error(`no answer, stop reason: ${response.stop_reason}`);
				return { reply: reply, products: await this.findProducts(shownIds) };
			}

			messages.push({ role: 'assistant', content: response.content });
			const results: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = [];
			for (const call of response.content) {
				if (call.type !== 'tool_use') continue;
				const args = (call.input ?? {}) as T;
				try {
					if (call.name === 'show_products') shownIds = toIds(args.productIds);
					const content = await this.runTool(call.name, args);
					results.push({ type: 'tool_result', tool_use_id: call.id, content: JSON.stringify(content) });
				} catch (err) {
					const text = err instanceof Error ? err.message : 'The tool failed';
					results.push({ type: 'tool_result', tool_use_id: call.id, content: text, is_error: true });
				}
			}
			messages.push({ role: 'user', content: results });
		}
		throw new Error('too many steps');
	}

	/** TOOLS: read only, and only what every visitor may see **/

	private async runTool(name: string, args: T): Promise<unknown> {
		switch (name) {
			case 'list_catalog': {
				const facets = await this.productService.getProductFacets({});
				return {
					categories: facets.categories.map((ele) => ({ name: ele.name, products: ele.count })),
					brands: facets.brands.map((ele) => ({ name: ele.key, products: ele.count })),
					priceRange: { from: facets.minPrice, to: facets.maxPrice },
				};
			}
			case 'search_products':
				return await this.searchProducts(args);
			case 'get_products':
				return (await this.findProducts(toIds(args.productIds))).map((ele) => ({
					...toShort(ele),
					description: ele.productDesc,
					specifications: Object.fromEntries(ele.productSpecs.map((spec) => [spec.specName, spec.specValue])),
					options: ele.productOptions.map(
						(option) => `${option.optionGroup}: ${option.optionValue} (${option.optionStock} left)`,
					),
					seller: ele.memberData?.memberStoreName,
				}));
			case 'get_store_info':
				return {
					shipping: shippingMethods.map((ele) => ({
						method: ele.shippingMethod,
						price: ele.shippingFee,
						freeFrom: ele.shippingFreeFrom,
						deliveryDays: ele.shippingDays,
					})),
					payment: this.paymentService
						.getPaymentOptions()
						.filter((ele) => ele.paymentAvailable)
						.map((ele) => ele.paymentMethod),
					loyaltyPoints: `${POINTS_PER_DOLLAR_SPENT} point per dollar of a delivered order, ${POINTS_FOR_ONE_DOLLAR} points are worth $1`,
				};
			case 'show_products':
				return { shown: (await this.findProducts(toIds(args.productIds))).map((ele) => ele.productTitle) };
			default:
				throw new Error('Unknown tool');
		}
	}

	private async searchProducts(args: T): Promise<unknown> {
		const search: T = { inStock: true };
		if (typeof args.text === 'string' && args.text.trim()) search.text = args.text.slice(0, 100);
		if (typeof args.brand === 'string' && args.brand) search.brandList = [args.brand];
		if (args.onSale === true) search.onSale = true;
		if (Number(args.minRating) >= 1) search.minRating = Math.min(5, Number(args.minRating));
		if (args.minPrice !== undefined || args.maxPrice !== undefined) {
			search.pricesRange = { start: Number(args.minPrice) || 0, end: Number(args.maxPrice) || 1000000 };
		}
		if (typeof args.category === 'string' && args.category) {
			const { categories } = await this.productService.getProductFacets({});
			const category = categories.find((ele) => ele.name.toLowerCase() === args.category.toLowerCase());
			if (!category) throw new Error(`No such category. Categories: ${categories.map((ele) => ele.name).join(', ')}`);
			search.categoryId = category.key;
		}

		const inquiry = { page: 1, limit: 8, ...(sorts[args.sort] ?? sorts.popular), search: search } as ProductsInquiry;
		const result = await this.productService.getProducts(null, inquiry);
		return { total: result.metaCounter[0]?.total ?? 0, products: result.list.map(toShort) };
	}

	private async findProducts(productIds: string[]): Promise<Product[]> {
		return productIds.length ? await this.productService.getProductsByIds(null, productIds) : [];
	}

	/** a ceiling for the bill, next to the limit per visitor in the resolver **/
	private countRequest(): void {
		const day = new Date().toISOString().slice(0, 10);
		if (this.usedToday.day !== day) this.usedToday = { day, count: 0 };
		const limit = Number(this.config.get<string>('ASSISTANT_DAILY_LIMIT')) || ASSISTANT_DAILY_LIMIT;
		if (this.usedToday.count >= limit) throw new BadRequestException(Message.ASSISTANT_BUSY);
		this.usedToday.count++;
	}
}

/** the ids come from the model, so anything that is not a product id is dropped **/
const toIds = (value: unknown): string[] =>
	(Array.isArray(value) ? value : []).filter((ele) => /^[0-9a-f]{24}$/i.test(String(ele))).slice(0, 4);

const toShort = (ele: Product) => ({
	id: String(ele._id),
	title: ele.productTitle,
	brand: ele.productBrand,
	category: ele.categoryData?.categoryName,
	priceNow: ele.productSalePrice ?? ele.productPrice,
	regularPrice: ele.productPrice,
	rating: ele.productReviews ? ele.productRating : null,
	reviews: ele.productReviews,
	stock: ele.productStock,
});
