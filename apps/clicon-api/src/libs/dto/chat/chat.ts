import { ObjectId } from 'mongoose';
import { MemberType } from '../../enums/member.enum';

/** the chat goes over its own WebSocket and not over GraphQL, so these are plain types **/
export interface ChatMember {
	_id: ObjectId;
	memberFullName: string;
	memberImage: string;
	memberType: MemberType;
}

export interface ChatMessage {
	_id: ObjectId;
	messageText: string;
	memberId: ObjectId;
	createdAt: Date;

	/** from aggregation **/
	memberData?: ChatMember;
}
