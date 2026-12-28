import { registerEnumType } from '@nestjs/graphql';

/** RETURNED: spent points of a cancelled order come back, REVOKED: earned points of a cancelled order go away **/
export enum PointType {
	EARNED = 'EARNED',
	USED = 'USED',
	RETURNED = 'RETURNED',
	REVOKED = 'REVOKED',
}

registerEnumType(PointType, {
	name: 'PointType',
});
