import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { RolesGuard } from './roles.guard';
import { MemberType } from '../../../libs/enums/member.enum';

describe('RolesGuard', () => {
	const makeContext = (authorization?: string) => {
		const request = { headers: { authorization }, body: {} as any };
		return { contextType: 'graphql', getHandler: () => null, getArgByIndex: () => ({ req: request }), request };
	};
	const makeGuard = (memberType: MemberType | null) =>
		new RolesGuard(
			{ get: () => [MemberType.ADMIN] } as any,
			{
				verifyToken: memberType
					? jest.fn().mockResolvedValue({ memberType })
					: jest.fn().mockRejectedValue(new Error()),
			} as any,
		);

	beforeAll(() => {
		jest.spyOn(console, 'info').mockImplementation();
		jest.spyOn(console, 'log').mockImplementation();
	});
	afterAll(() => jest.restoreAllMocks());

	it('lets an admin in and passes the member on', async () => {
		const context = makeContext('Bearer token');

		expect(await makeGuard(MemberType.ADMIN).canActivate(context)).toBe(true);
		expect(context.request.body.authMember.memberType).toBe(MemberType.ADMIN);
	});

	it.each([MemberType.USER, MemberType.SELLER])('stops a %s on an admin operation', async (memberType) => {
		await expect(makeGuard(memberType).canActivate(makeContext('Bearer token'))).rejects.toThrow(ForbiddenException);
	});

	it('stops a broken token', async () => {
		await expect(makeGuard(null).canActivate(makeContext('Bearer token'))).rejects.toThrow(UnauthorizedException);
	});
});
