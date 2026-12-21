import { registerEnumType } from '@nestjs/graphql';

/** "Ask for help" messages from the FAQ and customer support pages **/
export enum InquiryStatus {
	NEW = 'NEW',
	ANSWERED = 'ANSWERED',
	CLOSED = 'CLOSED',
}

registerEnumType(InquiryStatus, {
	name: 'InquiryStatus',
});
