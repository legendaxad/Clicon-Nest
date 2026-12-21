import { registerEnumType } from '@nestjs/graphql';

/** blog categories (screen 25 sidebar) **/
export enum BoardArticleCategory {
	NEWS = 'NEWS',
	REVIEWS = 'REVIEWS',
	GUIDES = 'GUIDES',
	DEALS = 'DEALS',
	GAMING = 'GAMING',
}

registerEnumType(BoardArticleCategory, {
	name: 'BoardArticleCategory',
});

export enum BoardArticleStatus {
	ACTIVE = 'ACTIVE',
	DELETE = 'DELETE',
}

registerEnumType(BoardArticleStatus, {
	name: 'BoardArticleStatus',
});
