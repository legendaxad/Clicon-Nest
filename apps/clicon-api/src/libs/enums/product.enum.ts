import { registerEnumType } from '@nestjs/graphql';

export enum ProductStatus {
	ACTIVE = 'ACTIVE',
	PAUSE = 'PAUSE',
	BLOCK = 'BLOCK',
	DELETE = 'DELETE',
}

registerEnumType(ProductStatus, {
	name: 'ProductStatus',
});

export enum ProductLabel {
	HOT = 'HOT',
	SALE = 'SALE',
	BEST_DEAL = 'BEST_DEAL',
	NEW = 'NEW',
}

registerEnumType(ProductLabel, {
	name: 'ProductLabel',
});

export enum ProductOptionGroup {
	COLOR = 'COLOR',
	SIZE = 'SIZE',
	MEMORY = 'MEMORY',
	STORAGE = 'STORAGE',
}

registerEnumType(ProductOptionGroup, {
	name: 'ProductOptionGroup',
});
