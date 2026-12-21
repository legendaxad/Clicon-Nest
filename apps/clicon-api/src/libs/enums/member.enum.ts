import { registerEnumType } from '@nestjs/graphql';

export enum MemberType {
	USER = 'USER',
	SELLER = 'SELLER',
	ADMIN = 'ADMIN',
}

registerEnumType(MemberType, {
	name: 'MemberType',
});

export enum MemberStatus {
	ACTIVE = 'ACTIVE',
	PENDING = 'PENDING',
	BLOCK = 'BLOCK',
	DELETE = 'DELETE',
}

registerEnumType(MemberStatus, {
	name: 'MemberStatus',
});

export enum MemberAuthType {
	EMAIL = 'EMAIL',
	GOOGLE = 'GOOGLE',
	APPLE = 'APPLE',
}

registerEnumType(MemberAuthType, {
	name: 'MemberAuthType',
});
