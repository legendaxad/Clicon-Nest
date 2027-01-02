import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import ChatMessageSchema from '../../schemas/ChatMessage.model';
import { ChatService } from './chat.service';

@Module({
	imports: [MongooseModule.forFeature([{ name: 'ChatMessage', schema: ChatMessageSchema }])],
	providers: [ChatService],
	exports: [ChatService],
})
export class ChatModule {}
