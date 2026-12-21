import { registerEnumType } from '@nestjs/graphql';

export enum Message {
	SOMETHING_WENT_WRONG = 'Something went wrong. Please try again later.',
	NO_DATA_FOUND = 'No matching data was found.',
	CREATE_FAILED = 'Failed to create the record. Please try again.',
	UPDATE_FAILED = 'Failed to update the record. Please try again.',
	REMOVE_FAILED = 'Failed to remove the item. Please try again.',
	DELETE_FAILED = 'Failed to delete the record. Please try again.',
	UPLOAD_FAILED = 'File upload failed. Please try again.',
	BAD_REQUEST = 'Invalid request. Please check your input and try again.',
	USED_MEMBER_EMAIL = 'This email address is already in use. Please use a different one.',
	NO_MEMBER_EMAIL = 'No member with that email address.',
	BLOCKED_MEMBER = 'Your account has been blocked. Please contact support.',
	WRONG_PASSWORD = 'Incorrect password. Please try again.',
	PASSWORDS_NOT_MATCH = 'Passwords do not match.',
	STORE_NAME_REQUIRED = 'Store name is required for seller accounts.',
	NOT_AUTHENTICATED = 'You are not authenticated. Please log in to continue.',
	TOKEN_NOT_EXIST = 'Authentication token is missing.',
	ONLY_SPECIFIC_ROLES_ALLOWED = 'You do not have permission to perform this action.',
	NOT_ALLOWED_REQUEST = 'This request is not allowed.',
	PROVIDE_ALLOWED_FORMAT = 'Invalid file format. Please upload a supported format.',
	NOT_ALLOWED_TARGET = 'This upload target is not allowed.',
	SELLER_NOT_APPROVED = 'Your store is waiting for approval. You can add products once it is approved.',
	NO_CATEGORY = 'This category does not exist.',
	USED_PRODUCT_SKU = 'You already have a product with this SKU.',
	USED_CATEGORY_SLUG = 'A category with this name already exists.',
	SALE_PRICE_TOO_HIGH = 'Sale price must be lower than the regular price.',
}

export enum Direction {
	ASC = 1,
	DESC = -1,
}
registerEnumType(Direction, {
	name: 'Direction',
});
