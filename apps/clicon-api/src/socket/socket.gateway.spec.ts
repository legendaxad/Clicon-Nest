import { Logger } from '@nestjs/common';
import { ObjectId } from 'bson';
import { WebSocket } from 'ws';
import { SocketGateway } from './socket.gateway';
import { Message } from '../libs/enums/common.enum';
import { MemberType } from '../libs/enums/member.enum';
import { CHAT_MAX_LENGTH, CHAT_MESSAGES_PER_WINDOW, CHAT_REQUESTS_PER_WINDOW } from '../libs/config';

describe('SocketGateway', () => {
	const buyer = { _id: new ObjectId(), memberType: MemberType.USER };
	const admin = { _id: new ObjectId(), memberType: MemberType.ADMIN };
	let members: Record<string, any>, chatService: any, gateway: SocketGateway;

	const connect = async (token?: string) => {
		const client: any = {
			readyState: WebSocket.OPEN,
			frames: [],
			send: (frame: string) => client.frames.push(JSON.parse(frame)),
			on: jest.fn(),
			close: jest.fn(),
			last: (event: string) => client.frames.filter((ele: any) => ele.event === event).pop()?.data,
		};
		gateway.handleConnection(client);
		await gateway.handleJoin(client, { token });
		return client;
	};

	beforeEach(() => {
		jest.spyOn(Logger.prototype, 'log').mockImplementation();
		members = { buyer, admin };
		chatService = {
			getLastMessages: jest.fn().mockResolvedValue([]),
			createMessage: jest.fn(async (memberId, messageText) => ({ memberId, messageText })),
			removeMessageByAdmin: jest.fn(),
		};
		gateway = new SocketGateway({ getAuthMember: async (token: string) => members[token] ?? null } as any, chatService);
	});
	afterAll(() => jest.restoreAllMocks());

	it('sends a message of a member to everybody, guests too', async () => {
		const member = await connect('buyer');
		const guest = await connect();

		await gateway.handleMessage(member, { text: '  hello  ' });

		expect(chatService.createMessage).toHaveBeenCalledWith(buyer._id, 'hello');
		expect(guest.last('message').messageText).toBe('hello');
		expect(member.last('message').messageText).toBe('hello');
	});

	it.each([undefined, 'broken'])('lets a guest (token: %s) read but not write', async (token) => {
		const guest = await connect(token);

		await gateway.handleMessage(guest, { text: 'hello' });

		expect(guest.last('joined').memberId).toBe('');
		expect(guest.last('error').message).toBe(Message.NOT_AUTHENTICATED);
		expect(chatService.createMessage).not.toHaveBeenCalled();
	});

	it('stops a member who was blocked after joining', async () => {
		const member = await connect('buyer');
		delete members.buyer;

		await gateway.handleMessage(member, { text: 'hello' });

		expect(member.last('error').message).toBe(Message.NOT_AUTHENTICATED);
		expect(chatService.createMessage).not.toHaveBeenCalled();
	});

	it.each([{}, null, { text: '   ' }, { text: 5 }, { text: 'a'.repeat(CHAT_MAX_LENGTH + 1) }])(
		'refuses an empty, wrong or too long message',
		async (payload) => {
			const member = await connect('buyer');

			await gateway.handleMessage(member, payload);

			expect(member.last('error').message).toBe(Message.BAD_REQUEST);
			expect(chatService.createMessage).not.toHaveBeenCalled();
		},
	);

	it('counts the speed limit for the member, not for each tab', async () => {
		const tabs = [await connect('buyer'), await connect('buyer')];

		for (let i = 0; i <= CHAT_MESSAGES_PER_WINDOW; i++) await gateway.handleMessage(tabs[i % 2], { text: `${i}` });

		expect(chatService.createMessage).toHaveBeenCalledTimes(CHAT_MESSAGES_PER_WINDOW);
		expect(tabs[CHAT_MESSAGES_PER_WINDOW % 2].last('error').message).toBe(Message.CHAT_TOO_FAST);
	});

	it('closes a connection that floods the server', async () => {
		const guest = await connect();

		for (let i = 0; i < CHAT_REQUESTS_PER_WINDOW; i++) await gateway.handleMessage(guest, { text: 'hello' });

		expect(guest.close).toHaveBeenCalledWith(1008, expect.any(String));
	});

	it('lets only the admin remove a message', async () => {
		const messageId = String(new ObjectId());
		const member = await connect('buyer');
		const boss = await connect('admin');

		await gateway.handleRemove(member, { messageId });
		expect(member.last('error').message).toBe(Message.ONLY_SPECIFIC_ROLES_ALLOWED);
		expect(chatService.removeMessageByAdmin).not.toHaveBeenCalled();

		await gateway.handleRemove(boss, { messageId });
		expect(member.last('remove')).toEqual({ _id: messageId });
	});

	it('counts a member with two tabs as one person', async () => {
		const guest = await connect();
		const tab = await connect('buyer');
		await connect('buyer');
		expect(guest.last('online').total).toBe(2);

		gateway.handleDisconnect(tab);
		expect(guest.last('online').total).toBe(2);
	});
});
