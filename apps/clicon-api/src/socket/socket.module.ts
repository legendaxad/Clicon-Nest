import { Module } from '@nestjs/common';
import { AuthModule } from '../components/auth/auth.module';
import { ChatModule } from '../components/chat/chat.module';
import { SocketGateway } from './socket.gateway';

@Module({
	imports: [AuthModule, ChatModule],
	providers: [SocketGateway],
})
export class SocketModule {}
