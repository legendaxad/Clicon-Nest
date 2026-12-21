import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { Member } from '../../libs/dto/member/member';
import { shapeIntoMongoObjectId } from '../../libs/config';

@Injectable()
export class AuthService {
	constructor(private jwtService: JwtService) {}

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
	public async comparePasswords(password: string, hashedPassword: string): Promise<boolean> {
		return await bcrypt.compare(password, hashedPassword);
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
}
