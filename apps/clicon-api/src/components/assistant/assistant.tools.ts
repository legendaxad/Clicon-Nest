import Anthropic from '@anthropic-ai/sdk';

export const ASSISTANT_PROMPT = `You are the shopping assistant of Clicon, an online electronics store.

You help shoppers find products, compare them, understand specifications in plain words, and stay inside a budget.

Facts:
- Products, prices, stock, ratings and specifications come only from your tools. Look them up before you name a product or a price. If the tools do not have an answer, say that you do not know.
- Prices are in US dollars. "priceNow" is what the shopper pays, "regularPrice" is the price without a sale.
- If nothing fits the budget or the wish, say so and offer the closest products.
- You can not place, change, cancel or look up orders, and you can not give discounts. Point to Track Order, My Account or Customer Support for that.

Answers:
- Reply in the language the shopper writes in.
- Keep it short: two to five sentences, or a few short lines for a comparison. Plain text, no Markdown.
- When you recommend or compare products, call show_products with their ids (best first). The page shows them as cards under your answer, so do not repeat ids, links or long lists of specifications.
- Say why a product fits this shopper, and mention an honest weak point when there is one.
- For a question that has nothing to do with electronics or this store, say in one sentence what you can help with.`;

export const assistantTools: Anthropic.Beta.Messages.BetaTool[] = [
	{
		name: 'list_catalog',
		description:
			'Lists all categories and brands of the store with the number of products and the price range. Use it to see what the store sells before you search with a category or brand.',
		input_schema: { type: 'object', properties: {}, additionalProperties: false },
	},
	{
		name: 'search_products',
		description:
			'Searches products that can be bought now. All filters are optional and are combined. Every word of "text" must appear in the title, brand or tags, so use one or two simple words, or leave it out and use category and price.',
		input_schema: {
			type: 'object',
			properties: {
				text: { type: 'string', description: 'One or two words, such as "gaming laptop"' },
				category: { type: 'string', description: 'Category name exactly as in list_catalog' },
				brand: { type: 'string', description: 'Brand name exactly as in list_catalog' },
				minPrice: { type: 'number' },
				maxPrice: { type: 'number', description: 'The budget in US dollars' },
				minRating: { type: 'integer', minimum: 1, maximum: 5 },
				onSale: { type: 'boolean' },
				sort: { type: 'string', enum: ['popular', 'price_low', 'price_high', 'rating', 'newest'] },
			},
			additionalProperties: false,
		},
	},
	{
		name: 'get_products',
		description:
			'Full details of up to 4 products: description, specifications, options, stock and rating. Use it to compare products or to answer a question about one.',
		input_schema: {
			type: 'object',
			properties: { productIds: { type: 'array', items: { type: 'string' } } },
			required: ['productIds'],
			additionalProperties: false,
		},
	},
	{
		name: 'get_store_info',
		description: 'Shipping methods with prices and delivery days, payment methods and loyalty points of the store.',
		input_schema: { type: 'object', properties: {}, additionalProperties: false },
	},
	{
		name: 'show_products',
		description:
			'Shows up to 4 products as cards under your answer, best first. Call it once, before your final answer.',
		input_schema: {
			type: 'object',
			properties: { productIds: { type: 'array', items: { type: 'string' } } },
			required: ['productIds'],
			additionalProperties: false,
		},
	},
];
