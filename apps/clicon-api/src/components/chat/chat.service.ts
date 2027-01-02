import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId } from 'mongoose';
import { ChatMessage } from '../../libs/dto/chat/chat';
import { Message } from '../../libs/enums/common.enum';
import { T } from '../../libs/types/common';
import { CHAT_HISTORY, lookupChatMember } from '../../libs/config';

@Injectable()
export class ChatService {
	constructor(@InjectModel('ChatMessage') private readonly chatMessageModel: Model<ChatMessage>) {}

	public async createMessage(memberId: ObjectId, messageText: string): Promise<ChatMessage> {
		try {
			const message = await this.chatMessageModel.create({ memberId: memberId, messageText: messageText });
			const result = await this.findMessages({ _id: message._id }, 1);
			return result[0];
		} catch (err) {
			console.log('Error, Service.model:', err instanceof Error ? err.message : err);
			throw new BadRequestException(Message.CREATE_FAILED);
		}
	}

	/** the newest messages, oldest first like a chat is read **/
	public async getLastMessages(): Promise<ChatMessage[]> {
		const result = await this.findMessages({}, CHAT_HISTORY);
		return result.reverse();
	}

	public async removeMessageByAdmin(messageId: ObjectId): Promise<ChatMessage> {
		const result: ChatMessage = await this.chatMessageModel.findByIdAndDelete(messageId).exec();
		if (!result) throw new InternalServerErrorException(Message.REMOVE_FAILED);
		return result;
	}

	private async findMessages(match: T, limit: number): Promise<ChatMessage[]> {
		return await this.chatMessageModel
			.aggregate([
				{ $match: match },
				{ $sort: { createdAt: -1, _id: -1 } },
				{ $limit: limit },
				lookupChatMember,
				{ $unwind: '$memberData' },
				{ $project: { messageText: 1, memberId: 1, createdAt: 1, memberData: 1 } },
			])
			.exec();
	}
}
