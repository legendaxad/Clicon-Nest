import { HttpException, Logger, OnModuleDestroy } from '@nestjs/common';
import {
	OnGatewayConnection,
	OnGatewayDisconnect,
	OnGatewayInit,
	SubscribeMessage,
	WebSocketGateway,
} from '@nestjs/websockets';
import { isMongoId } from 'class-validator';
import { WebSocket } from 'ws';
import { AuthService } from '../components/auth/auth.service';
import { ChatService } from '../components/chat/chat.service';
import { Member } from '../libs/dto/member/member';
import { Message } from '../libs/enums/common.enum';
import { MemberType } from '../libs/enums/member.enum';
import {
	CHAT_MAX_LENGTH,
	CHAT_MAX_PAYLOAD,
	CHAT_MESSAGES_PER_WINDOW,
	CHAT_PING_SECONDS,
	CHAT_REQUESTS_PER_WINDOW,
	CHAT_WINDOW_SECONDS,
	shapeIntoMongoObjectId,
} from '../libs/config';
import { T } from '../libs/types/common';

/** every frame is JSON: { event, data } **/
export enum ChatEvent {
	/** from the website: join { token? }, message { text }, remove { messageId } **/
	JOIN = 'join',
	MESSAGE = 'message',
	REMOVE = 'remove',
	/** to the website, next to message and remove **/
	JOINED = 'joined',
	ONLINE = 'online',
	ERROR = 'error',
}

interface ChatClient {
	joined: boolean;
	alive: boolean;
	token: string;
	memberId: string;
	requests: number[];
}

/** the public chat room on ws://.../chat: everybody reads, members write, the admin removes **/
@WebSocketGateway({ path: '/chat', maxPayload: CHAT_MAX_PAYLOAD })
export class SocketGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy {
	private readonly logger: Logger = new Logger('SocketGateway');
	private readonly clients = new Map<WebSocket, ChatClient>();
	/** by member and not by connection, so a second tab does not double the limit **/
	private readonly memberMessages = new Map<string, number[]>();
	private online: number = 0;
	private pingTimer: NodeJS.Timeout;

	constructor(
		private readonly authService: AuthService,
		private readonly chatService: ChatService,
	) {}

	/** LIFECYCLES **/
	public afterInit(): void {
		this.pingTimer = setInterval(() => this.pingClients(), CHAT_PING_SECONDS * 1000);
		this.logger.log('WebSocket Server Initialized: /chat');
	}

	public onModuleDestroy(): void {
		clearInterval(this.pingTimer);
	}

	public handleConnection(client: WebSocket): void {
		this.clients.set(client, { joined: false, alive: true, token: '', memberId: '', requests: [] });
		client.on('pong', () => {
			const info = this.clients.get(client);
			if (info) info.alive = true;
		});
		this.logger.log(`== Client connected total: ${this.clients.size}`);
	}

	public handleDisconnect(client: WebSocket): void {
		this.clients.delete(client);
		this.logger.log(`== Client disconnected total: ${this.clients.size}`);
		this.countOnline();
	}

	/** EVENTS **/
	@SubscribeMessage(ChatEvent.JOIN)
	public async handleJoin(client: WebSocket, payload: T): Promise<void> {
		const info = this.useRequest(client);
		if (!info || info.joined) return;
		try {
			const token = typeof payload?.token === 'string' ? payload.token : '';
			const authMember: Member | null = token ? await this.authService.getAuthMember(token) : null;
			if (authMember) {
				info.token = token;
				info.memberId = String(authMember._id);
			}
			// before the history is read: a message sent in between may come twice, but is never lost
			info.joined = true;
			const list = await this.chatService.getLastMessages();
			this.send(client, ChatEvent.JOINED, { memberId: info.memberId, memberType: authMember?.memberType ?? '', list });
			this.countOnline();
			this.send(client, ChatEvent.ONLINE, { total: this.online });
		} catch (err) {
			info.joined = false;
			this.sendError(client, err);
		}
	}

	@SubscribeMessage(ChatEvent.MESSAGE)
	public async handleMessage(client: WebSocket, payload: T): Promise<void> {
		const info = this.useRequest(client);
		if (!info) return;
		try {
			const authMember = await this.getMember(info);
			const text = typeof payload?.text === 'string' ? payload.text.trim() : '';
			if (!text || text.length > CHAT_MAX_LENGTH) throw new HttpException(Message.BAD_REQUEST, 400);
			if (!this.takeTurn(this.memberMessages, info.memberId, CHAT_MESSAGES_PER_WINDOW))
				throw new HttpException(Message.CHAT_TOO_FAST, 429);

			const message = await this.chatService.createMessage(authMember._id, text);
			this.broadcast(ChatEvent.MESSAGE, message);
		} catch (err) {
			this.sendError(client, err);
		}
	}

	@SubscribeMessage(ChatEvent.REMOVE)
	public async handleRemove(client: WebSocket, payload: T): Promise<void> {
		const info = this.useRequest(client);
		if (!info) return;
		try {
			const authMember = await this.getMember(info);
			if (authMember.memberType !== MemberType.ADMIN) throw new HttpException(Message.ONLY_SPECIFIC_ROLES_ALLOWED, 403);
			if (!isMongoId(payload?.messageId)) throw new HttpException(Message.BAD_REQUEST, 400);

			await this.chatService.removeMessageByAdmin(shapeIntoMongoObjectId(payload.messageId));
			this.broadcast(ChatEvent.REMOVE, { _id: payload.messageId });
		} catch (err) {
			this.sendError(client, err);
		}
	}

	/** asked again for every message: a blocked member or an old password stops working right away **/
	private async getMember(info: ChatClient): Promise<Member> {
		const authMember = info.token ? await this.authService.getAuthMember(info.token) : null;
		if (!authMember) throw new HttpException(Message.NOT_AUTHENTICATED, 401);
		return authMember;
	}

	/** counts every frame of a connection, and closes the one that floods the server **/
	private useRequest(client: WebSocket): ChatClient | null {
		const info = this.clients.get(client);
		if (!info) return null;
		info.requests = this.recent(info.requests);
		info.requests.push(Date.now());
		if (info.requests.length <= CHAT_REQUESTS_PER_WINDOW) return info;
		client.close(1008, 'Too many requests');
		return null;
	}

	private takeTurn(turns: Map<string, number[]>, key: string, limit: number): boolean {
		const recent = this.recent(turns.get(key) ?? []);
		const allowed = recent.length < limit;
		if (allowed) recent.push(Date.now());
		turns.set(key, recent);
		return allowed;
	}

	private recent(times: number[]): number[] {
		const from = Date.now() - CHAT_WINDOW_SECONDS * 1000;
		return times.filter((ele) => ele > from);
	}

	/** keeps Nginx from closing a quiet chat, and drops browsers that left without a goodbye **/
	private pingClients(): void {
		this.clients.forEach((info, client) => {
			if (!info.alive) return client.terminate();
			info.alive = false;
			client.ping();
		});
		this.memberMessages.forEach((times, memberId) => {
			if (!this.recent(times).length) this.memberMessages.delete(memberId);
		});
	}

	/** a member with two tabs is one person, guests are counted by connection **/
	private countOnline(): void {
		const members = new Set<string>();
		let guests = 0;
		this.clients.forEach((info) => {
			if (!info.joined) return;
			if (info.memberId) members.add(info.memberId);
			else guests++;
		});
		if (this.online === members.size + guests) return;
		this.online = members.size + guests;
		this.broadcast(ChatEvent.ONLINE, { total: this.online });
	}

	private broadcast(event: ChatEvent, data: any): void {
		const frame = JSON.stringify({ event, data });
		this.clients.forEach((info, client) => {
			if (info.joined && client.readyState === WebSocket.OPEN) client.send(frame);
		});
	}

	private send(client: WebSocket, event: ChatEvent, data: any): void {
		if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ event, data }));
	}

	private sendError(client: WebSocket, err: unknown): void {
		// only our own texts reach the visitor, the rest stays in the log
		if (!(err instanceof HttpException)) console.log('Error, SocketGateway:', err instanceof Error ? err.message : err);
		const message = err instanceof HttpException ? err.message : Message.SOMETHING_WENT_WRONG;
		this.send(client, ChatEvent.ERROR, { message });
	}
}
