import { JwtService } from '@nestjs/jwt';
import { ObjectId } from 'bson';
import { AuthService } from './auth.service';
import { MemberType } from '../../libs/enums/member.enum';

describe('AuthService', () => {
	const authService = new AuthService(new JwtService({ secret: 'test-secret', signOptions: { expiresIn: '1h' } }));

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
		const member = await authService.verifyToken(token);

		expect(String(member._id)).toBe(String(_id));
		expect(member.memberType).toBe(MemberType.SELLER);
		expect(member.memberPassword).toBeUndefined();
	});

	it('refuses a token signed with another secret', async () => {
		const token = await new JwtService({ secret: 'other-secret' }).signAsync({ memberType: MemberType.ADMIN });

		await expect(authService.verifyToken(token)).rejects.toThrow();
	});
});
