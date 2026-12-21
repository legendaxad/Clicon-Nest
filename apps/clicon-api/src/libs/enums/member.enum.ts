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

/** the two saved addresses of screens 31 and 34 **/
export enum AddressType {
	BILLING = 'BILLING',
	SHIPPING = 'SHIPPING',
}

registerEnumType(AddressType, {
	name: 'AddressType',
});

export enum CardBrand {
	VISA = 'VISA',
	MASTERCARD = 'MASTERCARD',
	AMEX = 'AMEX',
	OTHER = 'OTHER',
}

registerEnumType(CardBrand, {
	name: 'CardBrand',
});
