import { registerEnumType } from '@nestjs/graphql';

export enum CategoryStatus {
	ACTIVE = 'ACTIVE',
	HIDDEN = 'HIDDEN',
	DELETE = 'DELETE',
}

registerEnumType(CategoryStatus, {
	name: 'CategoryStatus',
});
