import { registerEnumType } from '@nestjs/graphql';

export enum BrandStatus {
	ACTIVE = 'ACTIVE',
	HIDDEN = 'HIDDEN',
}

registerEnumType(BrandStatus, {
	name: 'BrandStatus',
});
