import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId } from 'mongoose';
import { Member, Members } from '../../libs/dto/member/member';
import { MeFollowed } from '../../libs/dto/follow/follow';
import {
	ChangePasswordInput,
	ForgotPasswordInput,
	LoginInput,
	MemberAddressInput,
	MemberCardInput,
	MemberInput,
	MembersInquiry,
	ResetPasswordInput,
	VerifyEmailInput,
} from '../../libs/dto/member/member.input';
import { AddressType, MemberStatus, MemberType } from '../../libs/enums/member.enum';
import { Direction, Message } from '../../libs/enums/common.enum';
import { AuthService } from '../auth/auth.service';
import { MemberUpdate, MemberUpdateByAdmin } from '../../libs/dto/member/member.update';
import { StatisticModifier, T } from '../../libs/types/common';
import {
	escapeRegex,
	getCardBrand,
	isCardExpired,
	isValidCardNumber,
	MAX_SAVED_CARDS,
	memberPrivateFields,
} from '../../libs/config';
import moment from 'moment';
import { ViewService } from '../view/view.service';
import { ViewGroup } from '../../libs/enums/view.enum';
import { CodeService } from '../code/code.service';
import { MailService } from '../mail/mail.service';
import { CodeType } from '../../libs/enums/code.enum';

@Injectable()
export class MemberService {
	constructor(
		@InjectModel('Member') private readonly memberModel: Model<Member>,
		@InjectModel('Follow') private readonly followModel: Model<T>,
		private authService: AuthService,
		private viewService: ViewService,
		private codeService: CodeService,
		private mailService: MailService,
	) {}

	public async signup(input: MemberInput): Promise<Member> {
		if (input.memberType === MemberType.SELLER) {
			if (!input.memberStoreName) throw new BadRequestException(Message.STORE_NAME_REQUIRED);
			// sellers wait for super admin approval before they can sell
			input.memberStatus = MemberStatus.PENDING;
		} else delete input.memberStoreName;

		input.memberPassword = await this.authService.hashPassword(input.memberPassword);
		try {
			const result = await this.memberModel.create(input);
			result.accessToken = await this.authService.createToken(result);
			await this.sendVerifyCode(result).catch(() => null);
			return result;
		} catch (err) {
			console.log('Error, Service.model:', err instanceof Error ? err.message : err);
			throw new BadRequestException(Message.USED_MEMBER_EMAIL);
		}
	}

	public async login(input: LoginInput): Promise<Member> {
		const { memberEmail, memberPassword } = input;
		const response: Member = await this.memberModel
			.findOne({ memberEmail: memberEmail.toLowerCase() })
			.select('+memberPassword')
			.exec();

		if (!response || response.memberStatus === MemberStatus.DELETE) {
			throw new InternalServerErrorException(Message.NO_MEMBER_EMAIL);
		} else if (response.memberStatus === MemberStatus.BLOCK) {
			throw new InternalServerErrorException(Message.BLOCKED_MEMBER);
		}

		const isMatch = await this.authService.comparePasswords(memberPassword, response.memberPassword);
		if (!isMatch) throw new InternalServerErrorException(Message.WRONG_PASSWORD);

		response.accessToken = await this.authService.createToken(response);
		return response;
	}

	public async updateMember(memberId: ObjectId, input: MemberUpdate): Promise<Member> {
		const result: Member = await this.memberModel
			.findOneAndUpdate(
				{
					_id: memberId,
					memberStatus: { $in: [MemberStatus.ACTIVE, MemberStatus.PENDING] },
				},
				input,
				{ returnDocument: 'after' },
			)
			.exec();
		if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);

		result.accessToken = await this.authService.createToken(result);
		return result;
	}

	public async changePassword(memberId: ObjectId, input: ChangePasswordInput): Promise<Member> {
		const { currentPassword, newPassword, confirmPassword } = input;
		if (newPassword !== confirmPassword) throw new BadRequestException(Message.PASSWORDS_NOT_MATCH);

		const member: Member = await this.memberModel.findById(memberId).select('+memberPassword').exec();
		if (!member) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		const isMatch = await this.authService.comparePasswords(currentPassword, member.memberPassword);
		if (!isMatch) throw new BadRequestException(Message.WRONG_PASSWORD);

		const memberPassword = await this.authService.hashPassword(newPassword);
		const result: Member = await this.memberModel
			.findByIdAndUpdate(memberId, { memberPassword: memberPassword }, { returnDocument: 'after' })
			.exec();
		if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);

		result.accessToken = await this.authService.createToken(result);
		return result;
	}

	/** always answers the same way, so nobody can find out which emails have an account **/
	public async forgotPassword(input: ForgotPasswordInput): Promise<string> {
		const member: Member = await this.memberModel
			.findOne({ memberEmail: input.memberEmail.toLowerCase(), memberStatus: { $ne: MemberStatus.DELETE } })
			.lean()
			.exec();
		if (!member || member.memberStatus === MemberStatus.BLOCK) return Message.CODE_SENT;

		// a "wait" error here would show that the email has an account, so it answers the same way
		const code = await this.codeService.createCode(member._id, CodeType.RESET_PASSWORD).catch(() => null);
		if (!code) return Message.CODE_SENT;
		await this.mailService.sendCode(
			member.memberEmail,
			'Reset your Clicon password',
			'Reset Password',
			`Hi ${member.memberFullName}, use this code to choose a new password for your Clicon account.`,
			code,
		);
		return Message.CODE_SENT;
	}

	public async resetPassword(input: ResetPasswordInput): Promise<Member> {
		const { memberEmail, code, newPassword, confirmPassword } = input;
		if (newPassword !== confirmPassword) throw new BadRequestException(Message.PASSWORDS_NOT_MATCH);

		const member: Member = await this.memberModel
			.findOne({ memberEmail: memberEmail.toLowerCase(), memberStatus: { $ne: MemberStatus.DELETE } })
			.lean()
			.exec();
		if (!member) throw new BadRequestException(Message.WRONG_CODE);
		if (member.memberStatus === MemberStatus.BLOCK) throw new BadRequestException(Message.BLOCKED_MEMBER);

		await this.codeService.useCode(member._id, CodeType.RESET_PASSWORD, code);

		// the code reached the inbox, so the email is verified too
		const memberPassword = await this.authService.hashPassword(newPassword);
		const result: Member = await this.memberModel
			.findByIdAndUpdate(
				member._id,
				{ memberPassword: memberPassword, memberVerified: true },
				{ returnDocument: 'after' },
			)
			.exec();
		if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);

		result.accessToken = await this.authService.createToken(result);
		return result;
	}

	public async sendVerifyEmail(memberId: ObjectId): Promise<string> {
		const member: Member = await this.memberModel.findById(memberId).lean().exec();
		if (!member) throw new InternalServerErrorException(Message.NO_DATA_FOUND);
		if (member.memberVerified) throw new BadRequestException(Message.ALREADY_VERIFIED);

		await this.sendVerifyCode(member);
		return Message.VERIFY_CODE_SENT;
	}

	public async verifyEmail(memberId: ObjectId, input: VerifyEmailInput): Promise<Member> {
		const member: Member = await this.memberModel.findById(memberId).lean().exec();
		if (!member) throw new InternalServerErrorException(Message.NO_DATA_FOUND);
		if (member.memberVerified) throw new BadRequestException(Message.ALREADY_VERIFIED);

		await this.codeService.useCode(memberId, CodeType.VERIFY_EMAIL, input.code);

		const result: Member = await this.memberModel
			.findByIdAndUpdate(memberId, { memberVerified: true }, { returnDocument: 'after' })
			.exec();
		if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);

		result.accessToken = await this.authService.createToken(result);
		return result;
	}

	private async sendVerifyCode(member: Member): Promise<void> {
		const code = await this.codeService.createCode(member._id, CodeType.VERIFY_EMAIL);
		await this.mailService.sendCode(
			member.memberEmail,
			'Verify your Clicon email',
			'Verify Your Email Address',
			`Hi ${member.memberFullName}, welcome to Clicon! Enter this code to verify your email address.`,
			code,
		);
	}

	public async updateMemberAddress(memberId: ObjectId, input: MemberAddressInput): Promise<Member> {
		const targetKey = input.addressType === AddressType.BILLING ? 'memberBillingAddress' : 'memberShippingAddress';
		const result: Member = await this.memberModel
			.findOneAndUpdate(
				{ _id: memberId, memberStatus: { $in: [MemberStatus.ACTIVE, MemberStatus.PENDING] } },
				{ [targetKey]: input.address },
				{ returnDocument: 'after' },
			)
			.lean()
			.exec();
		if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);
		return result;
	}

	public async addMemberCard(memberId: ObjectId, input: MemberCardInput): Promise<Member> {
		const cardNumber = input.cardNumber.replace(/\s/g, '');
		if (!isValidCardNumber(cardNumber)) throw new BadRequestException(Message.CARD_INVALID);
		if (isCardExpired(input.cardExpiry)) throw new BadRequestException(Message.CARD_EXPIRED);

		const card = {
			cardBrand: getCardBrand(cardNumber),
			cardLast4: cardNumber.slice(-4),
			cardName: input.cardName.trim(),
			cardExpiry: input.cardExpiry,
		};
		// the size check is in the filter, so two quick clicks can not pass the limit
		const result: Member = await this.memberModel
			.findOneAndUpdate(
				{
					_id: memberId,
					[`memberCards.${MAX_SAVED_CARDS - 1}`]: { $exists: false },
					memberCards: { $not: { $elemMatch: { cardLast4: card.cardLast4, cardExpiry: card.cardExpiry } } },
				},
				{ $push: { memberCards: card } },
				{ returnDocument: 'after' },
			)
			.lean()
			.exec();
		if (!result) throw new BadRequestException(Message.CARD_LIMIT);
		return result;
	}

	public async removeMemberCard(memberId: ObjectId, cardId: ObjectId): Promise<Member> {
		const result: Member = await this.memberModel
			.findOneAndUpdate({ _id: memberId }, { $pull: { memberCards: { _id: cardId } } }, { returnDocument: 'after' })
			.lean()
			.exec();
		if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);
		return result;
	}

	/** checkout pays with a saved card: the card must belong to the member and still be valid **/
	public async getMemberCard(memberId: ObjectId, cardId: ObjectId) {
		const member: Member = await this.memberModel.findById(memberId).select('memberCards').lean().exec();
		const card = member?.memberCards?.find((ele) => String(ele._id) === String(cardId));
		if (!card) throw new BadRequestException(Message.CARD_REQUIRED);
		if (isCardExpired(card.cardExpiry)) throw new BadRequestException(Message.CARD_EXPIRED);
		return card;
	}

	public async getMyProfile(memberId: ObjectId): Promise<Member> {
		const result: Member = await this.memberModel.findById(memberId).lean().exec();
		if (!result) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		return result;
	}

	public async getMember(memberId: ObjectId, targetId: ObjectId): Promise<Member> {
		const search: T = {
			_id: targetId,
			memberStatus: {
				$in: [MemberStatus.ACTIVE, MemberStatus.BLOCK],
			},
		};
		const isMe = memberId && String(memberId) === String(targetId);
		const targetMember: Member = await this.memberModel
			.findOne(search)
			.select(isMe ? {} : memberPrivateFields)
			.lean()
			.exec();
		if (!targetMember) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		if (memberId && String(memberId) !== String(targetId)) {
			const viewInput = { memberId: memberId, viewRefId: targetId, viewGroup: ViewGroup.MEMBER };
			const newView = await this.viewService.recordView(viewInput);
			if (newView) {
				await this.memberModel
					.findOneAndUpdate(search, { $inc: { memberViews: 1 } }, { returnDocument: 'after' })
					.exec();
				targetMember.memberViews++;
			}
		}
		targetMember.meFollowed = await this.checkFollowExistence(memberId, targetId);

		return targetMember;
	}

	public async checkFollowExistence(followerId: ObjectId, followingId: ObjectId): Promise<MeFollowed[]> {
		if (!followerId) return [];
		const result = await this.followModel.exists({ followerId: followerId, followingId: followingId }).exec();
		return result ? [{ followerId: followerId, followingId: followingId, myFollowing: true }] : [];
	}

	public async getAllMembersByAdmin(input: MembersInquiry): Promise<Members> {
		const { memberStatus, memberType, text } = input.search;
		const match: T = {};
		const sort: T = { [input?.sort ?? 'createdAt']: input?.direction ?? Direction.DESC };

		if (memberStatus) match.memberStatus = memberStatus;
		if (memberType) match.memberType = memberType;
		if (text) {
			const regex = new RegExp(escapeRegex(text), 'i');
			match.$or = [{ memberFullName: regex }, { memberEmail: regex }, { memberStoreName: regex }];
		}
		console.log('match:', match);

		const result = await this.memberModel
			.aggregate([
				{ $match: match },
				{ $sort: sort },
				{
					$facet: {
						list: [{ $skip: (input.page - 1) * input.limit }, { $limit: input.limit }],
						metaCounter: [{ $count: 'total' }],
					},
				},
			])
			.exec();
		if (!result.length) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		return result[0];
	}

	public async updateMemberByAdmin(input: MemberUpdateByAdmin): Promise<Member> {
		const target: Member = await this.memberModel.findById(input._id).lean().exec();
		if (!target) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		// seller approval: PENDING -> ACTIVE
		if (
			target.memberType === MemberType.SELLER &&
			target.memberStatus === MemberStatus.PENDING &&
			input.memberStatus === MemberStatus.ACTIVE
		) {
			input.approvedAt = moment().toDate();
		}
		if (input.memberStatus === MemberStatus.DELETE) input.deletedAt = moment().toDate();

		const result: Member = await this.memberModel
			.findOneAndUpdate({ _id: input._id }, input, { returnDocument: 'after' })
			.exec();
		if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);

		return result;
	}

	public async memberStatsEditor(input: StatisticModifier): Promise<Member> {
		const { _id, targetKey, modifier } = input;
		return await this.memberModel
			.findByIdAndUpdate(
				_id,
				{
					$inc: { [targetKey]: modifier },
				},
				{ returnDocument: 'after' },
			)
			.exec();
	}
}
