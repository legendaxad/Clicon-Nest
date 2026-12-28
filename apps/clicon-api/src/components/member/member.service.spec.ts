import { MemberService } from './member.service';
import { MemberStatus, MemberType } from '../../libs/enums/member.enum';
import { Message } from '../../libs/enums/common.enum';
import { mockQuery } from '../../libs/test/mockQuery';

describe('MemberService', () => {
	let memberModel: any, authService: any, memberService: MemberService;

	beforeEach(() => {
		memberModel = {
			create: jest.fn(async (input) => ({ ...input, _id: 'memberId' })),
			findOne: jest.fn(),
			findById: jest.fn(),
			findOneAndUpdate: jest.fn((_filter, input) => mockQuery(input)),
		};
		authService = {
			hashPassword: jest.fn().mockResolvedValue('hashed'),
			comparePasswords: jest.fn(async (password) => password === 'right1234'),
			createToken: jest.fn().mockResolvedValue('token'),
			clearMemberCache: jest.fn(),
		};
		const codeService = { createCode: jest.fn().mockResolvedValue('123456') };
		const mailService = { sendCode: jest.fn().mockResolvedValue(undefined) };
		memberService = new MemberService(
			memberModel,
			{} as any,
			authService,
			{} as any,
			codeService as any,
			mailService as any,
			{} as any,
		);
	});

	describe('signup', () => {
		it('keeps a new seller PENDING, even if the request asks for ACTIVE', async () => {
			const result = await memberService.signup({
				memberType: MemberType.SELLER,
				memberStoreName: 'New Shop',
				memberPassword: 'right1234',
				memberStatus: MemberStatus.ACTIVE,
			} as any);

			expect(result.memberStatus).toBe(MemberStatus.PENDING);
			expect(result.memberPassword).toBe('hashed');
			expect(result.accessToken).toBe('token');
		});

		it('asks a seller for a store name', async () => {
			const input = { memberType: MemberType.SELLER, memberPassword: 'right1234' } as any;

			await expect(memberService.signup(input)).rejects.toThrow(Message.STORE_NAME_REQUIRED);
			expect(memberModel.create).not.toHaveBeenCalled();
		});

		it('drops the store name of a buyer', async () => {
			const input = { memberType: MemberType.USER, memberStoreName: 'Fake Shop', memberPassword: 'right1234' } as any;

			expect((await memberService.signup(input)).memberStoreName).toBeUndefined();
		});
	});

	describe('login', () => {
		const login = (memberPassword: string) =>
			memberService.login({ memberEmail: 'Kevin@Clicon.com', memberPassword } as any);

		it('signs in with the right password, in any letter case of the email', async () => {
			memberModel.findOne.mockReturnValue(mockQuery({ memberStatus: MemberStatus.ACTIVE }));

			expect((await login('right1234')).accessToken).toBe('token');
			expect(memberModel.findOne).toHaveBeenCalledWith({ memberEmail: 'kevin@clicon.com' });
		});

		it('refuses a wrong password', async () => {
			memberModel.findOne.mockReturnValue(mockQuery({ memberStatus: MemberStatus.ACTIVE }));

			await expect(login('wrong1234')).rejects.toThrow(Message.WRONG_LOGIN);
		});

		it('gives the same answer for an email that has no account', async () => {
			memberModel.findOne.mockReturnValue(mockQuery(null));
			authService.comparePasswords.mockResolvedValue(false);

			await expect(login('right1234')).rejects.toThrow(Message.WRONG_LOGIN);
		});

		it.each([
			[MemberStatus.BLOCK, Message.BLOCKED_MEMBER],
			[MemberStatus.DELETE, Message.WRONG_LOGIN],
		])('refuses a %s member, even with the right password', async (memberStatus, message) => {
			memberModel.findOne.mockReturnValue(mockQuery({ memberStatus }));

			await expect(login('right1234')).rejects.toThrow(message);
		});
	});

	it('makes old tokens invalid when the password changes', async () => {
		memberModel.findById.mockReturnValue(mockQuery({ memberPassword: 'hashed' }));
		memberModel.findByIdAndUpdate = jest.fn((_id, input) => mockQuery(input));
		await memberService.changePassword(
			'memberId' as any,
			{
				currentPassword: 'right1234',
				newPassword: 'fresh1234',
				confirmPassword: 'fresh1234',
			} as any,
		);

		expect(memberModel.findByIdAndUpdate.mock.calls[0][1].passwordChangedAt).toBeInstanceOf(Date);
		expect(authService.clearMemberCache).toHaveBeenCalledWith('memberId');
	});

	describe('updateMemberByAdmin', () => {
		const approve = (memberStatus: MemberStatus) => {
			memberModel.findById.mockReturnValue(mockQuery({ memberType: MemberType.SELLER, memberStatus }));
			return memberService.updateMemberByAdmin({ _id: 'sellerId', memberStatus: MemberStatus.ACTIVE } as any);
		};

		it('saves the approval date when a PENDING seller becomes ACTIVE', async () => {
			const result = await approve(MemberStatus.PENDING);

			expect(result.memberStatus).toBe(MemberStatus.ACTIVE);
			expect(result.approvedAt).toBeInstanceOf(Date);
		});

		it('does not count unblocking a seller as an approval', async () => {
			expect((await approve(MemberStatus.BLOCK)).approvedAt).toBeUndefined();
		});
	});
});
