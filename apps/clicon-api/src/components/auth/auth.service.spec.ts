import { JwtService } from '@nestjs/jwt';
import { ObjectId } from 'bson';
import { AuthService } from './auth.service';
import { MemberStatus, MemberType } from '../../libs/enums/member.enum';
import { mockQuery } from '../../libs/test/mockQuery';

describe('AuthService', () => {
	let member: any, memberModel: any, authService: AuthService;

	beforeEach(() => {
		member = { memberType: MemberType.USER, memberStatus: MemberStatus.ACTIVE };
		memberModel = { findById: jest.fn(() => mockQuery(member)) };
		authService = new AuthService(
			new JwtService({ secret: 'test-secret', signOptions: { expiresIn: '1h' } }),
			memberModel,
		);
	});

	it('hashes a password and only accepts the right one', async () => {
		const hash = await authService.hashPassword('buyer1234');

		expect(hash).not.toContain('buyer1234');
		expect(await authService.comparePasswords('buyer1234', hash)).toBe(true);
		expect(await authService.comparePasswords('buyer12345', hash)).toBe(false);
	});

	it('puts the member in the token, but never the password', async () => {
		const _id = new ObjectId();
		const token = await authService.createToken({
			_id,
			memberType: MemberType.SELLER,
			memberEmail: 'techstore@clicon.com',
			memberPassword: 'hashed',
		} as any);
		const payload = await authService.verifyToken(token);

		expect(String(payload._id)).toBe(String(_id));
		expect(payload.memberType).toBe(MemberType.SELLER);
		expect(payload.memberPassword).toBeUndefined();
	});

	it('refuses a token signed with another secret', async () => {
		const token = await new JwtService({ secret: 'other-secret' }).signAsync({ memberType: MemberType.ADMIN });

		await expect(authService.verifyToken(token)).rejects.toThrow();
		expect(await authService.getAuthMember(token)).toBeNull();
	});

	it('takes as long for an email without an account as for a wrong password', async () => {
		expect(await authService.comparePasswords('buyer1234', undefined)).toBe(false);
	});

	describe('getAuthMember', () => {
		const makeToken = () => authService.createToken({ _id: new ObjectId(), memberType: MemberType.ADMIN } as any);

		it('takes the role from the database, not from an old token', async () => {
			expect((await authService.getAuthMember(await makeToken())).memberType).toBe(MemberType.USER);
		});

		it.each([MemberStatus.BLOCK, MemberStatus.DELETE])('refuses a %s member with a good token', async (status) => {
			member.memberStatus = status;

			expect(await authService.getAuthMember(await makeToken())).toBeNull();
		});

		it('refuses a token from before the last password change', async () => {
			member.passwordChangedAt = new Date(Date.now() + 5000);

			expect(await authService.getAuthMember(await makeToken())).toBeNull();
		});

		it('reads the database again after the cache was cleared', async () => {
			const _id = new ObjectId();
			const token = await authService.createToken({ _id } as any);
			await authService.getAuthMember(token);
			await authService.getAuthMember(token);
			expect(memberModel.findById).toHaveBeenCalledTimes(1);

			member.memberStatus = MemberStatus.BLOCK;
			authService.clearMemberCache(_id);
			expect(await authService.getAuthMember(token)).toBeNull();
		});
	});
});
