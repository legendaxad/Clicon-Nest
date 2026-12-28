import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { Model } from 'mongoose';
import { Member } from '../../libs/dto/member/member';
import { MemberStatus } from '../../libs/enums/member.enum';
import { MEMBER_CACHE_SECONDS, shapeIntoMongoObjectId } from '../../libs/config';
import { T } from '../../libs/types/common';

/** compared against when the email has no account, so both answers take the same time **/
const DUMMY_HASH = '$2a$10$oReufUwvZDsua.yMUjAAdOwOvdahNKEcHKzkzNeuoJIPR151QGqN.';

@Injectable()
export class AuthService {
	private readonly memberCache = new Map<string, { member: T | null; expiresAt: number }>();

	constructor(
		private jwtService: JwtService,
		@InjectModel('Member') private readonly memberModel: Model<Member>,
	) {}

	/**
	 * Hashes a plain-text password using a generated salt before saving to the database.
	 */
	public async hashPassword(memberPassword: string): Promise<string> {
		const salt = await bcrypt.genSalt();
		return await bcrypt.hash(memberPassword, salt);
	}

	/**
	 * Compares a plain-text login password with the stored hashed password.
	 */
	public async comparePasswords(password: string, hashedPassword?: string): Promise<boolean> {
		return await bcrypt.compare(password, hashedPassword ?? DUMMY_HASH);
	}

	/**
	 * Generates a signed JWT containing the member data the client needs (clicon-web decodes it into userVar).
	 */
	public async createToken(member: Member): Promise<string> {
		const payload: Record<string, any> = {
			_id: member._id,
			memberType: member.memberType,
			memberStatus: member.memberStatus,
			memberAuthType: member.memberAuthType,
			memberEmail: member.memberEmail,
			memberFullName: member.memberFullName,
			memberPhone: member.memberPhone,
			memberImage: member.memberImage,
			memberVerified: member.memberVerified,
			memberStoreName: member.memberStoreName,
			memberStoreLogo: member.memberStoreLogo,
		};

		return await this.jwtService.signAsync(payload);
	}

	public async verifyToken(token: string): Promise<Member> {
		const member = await this.jwtService.verifyAsync(token);

		member._id = shapeIntoMongoObjectId(member._id);

		return member;
	}

	/**
	 * What every guard uses: a good signature is not enough, because a token lives 30 days.
	 * The role and status come from the database, so a blocked member or an old password stops working right away.
	 */
	public async getAuthMember(token: string): Promise<Member | null> {
		const authMember: T | null = await this.verifyToken(token).catch(() => null);
		if (!authMember) return null;

		const member = await this.findMember(String(authMember._id));
		if (!member || [MemberStatus.BLOCK, MemberStatus.DELETE].includes(member.memberStatus)) return null;

		const changedAt = member.passwordChangedAt ? Math.floor(new Date(member.passwordChangedAt).getTime() / 1000) : 0;
		if ((authMember.iat ?? 0) < changedAt) return null;

		return { ...authMember, memberType: member.memberType, memberStatus: member.memberStatus } as Member;
	}

	/** called after a block, a role change or a new password **/
	public clearMemberCache(memberId: any): void {
		this.memberCache.delete(String(memberId));
	}

	private async findMember(memberId: string): Promise<T | null> {
		const cached = this.memberCache.get(memberId);
		if (cached && cached.expiresAt > Date.now()) return cached.member;

		const member = await this.memberModel
			.findById(memberId)
			.select('memberType memberStatus passwordChangedAt')
			.lean()
			.exec();
		if (this.memberCache.size > 5000) this.memberCache.clear();
		this.memberCache.set(memberId, { member, expiresAt: Date.now() + MEMBER_CACHE_SECONDS * 1000 });
		return member;
	}
}
