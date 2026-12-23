import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { MemberService } from './member.service';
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
import { Member, Members } from '../../libs/dto/member/member';
import { BadRequestException, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/guards/auth.guard';
import { AuthMember } from '../auth/decorators/authMember.decorator';
import { ObjectId } from 'mongoose';
import { Roles } from '../auth/decorators/roles.decorator';
import { MemberType } from '../../libs/enums/member.enum';
import { RolesGuard } from '../auth/guards/roles.guard';
import { MemberUpdate, MemberUpdateByAdmin } from '../../libs/dto/member/member.update';
import { availableUploadTargets, getSerialForImage, shapeIntoMongoObjectId, validMimeTypes } from '../../libs/config';
import { WithoutGuard } from '../auth/guards/without.guard';
import GraphQLUpload from 'graphql-upload/GraphQLUpload.js';
import { FileUpload } from 'graphql-upload/Upload.js';
import { createWriteStream } from 'fs';
import { Message } from '../../libs/enums/common.enum';

@Resolver()
export class MemberResolver {
	constructor(private readonly memberService: MemberService) {}

	@Mutation(() => Member)
	public async signup(@Args('input') input: MemberInput): Promise<Member> {
		console.log('Mutation: signup');
		return await this.memberService.signup(input);
	}

	@Mutation(() => String)
	public async forgotPassword(@Args('input') input: ForgotPasswordInput): Promise<string> {
		console.log('Mutation: forgotPassword');
		return await this.memberService.forgotPassword(input);
	}

	@Mutation(() => Member)
	public async resetPassword(@Args('input') input: ResetPasswordInput): Promise<Member> {
		console.log('Mutation: resetPassword');
		return await this.memberService.resetPassword(input);
	}

	@Mutation(() => Member)
	public async login(@Args('input') input: LoginInput): Promise<Member> {
		console.log('Mutation: login');
		return await this.memberService.login(input);
	}

	// AUTHENTICATED: USER, SELLER, ADMIN
	@UseGuards(AuthGuard)
	@Mutation(() => Member)
	public async updateMember(
		@Args('input') input: MemberUpdate,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Member> {
		console.log('Mutation: updateMember');
		return await this.memberService.updateMember(memberId, input);
	}

	@UseGuards(AuthGuard)
	@Mutation(() => Member)
	public async changePassword(
		@Args('input') input: ChangePasswordInput,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Member> {
		console.log('Mutation: changePassword');
		return await this.memberService.changePassword(memberId, input);
	}

	@UseGuards(AuthGuard)
	@Mutation(() => Member)
	public async updateMemberAddress(
		@Args('input') input: MemberAddressInput,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Member> {
		console.log('Mutation: updateMemberAddress');
		return await this.memberService.updateMemberAddress(memberId, input);
	}

	@UseGuards(AuthGuard)
	@Mutation(() => Member)
	public async addMemberCard(
		@Args('input') input: MemberCardInput,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Member> {
		console.log('Mutation: addMemberCard');
		return await this.memberService.addMemberCard(memberId, input);
	}

	@UseGuards(AuthGuard)
	@Mutation(() => Member)
	public async removeMemberCard(@Args('cardId') input: string, @AuthMember('_id') memberId: ObjectId): Promise<Member> {
		console.log('Mutation: removeMemberCard');
		const cardId = shapeIntoMongoObjectId(input);
		return await this.memberService.removeMemberCard(memberId, cardId);
	}

	@UseGuards(AuthGuard)
	@Mutation(() => String)
	public async sendVerifyEmail(@AuthMember('_id') memberId: ObjectId): Promise<string> {
		console.log('Mutation: sendVerifyEmail');
		return await this.memberService.sendVerifyEmail(memberId);
	}

	@UseGuards(AuthGuard)
	@Mutation(() => Member)
	public async verifyEmail(
		@Args('input') input: VerifyEmailInput,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<Member> {
		console.log('Mutation: verifyEmail');
		return await this.memberService.verifyEmail(memberId, input);
	}

	@UseGuards(AuthGuard)
	@Query(() => Member)
	public async getMyProfile(@AuthMember('_id') memberId: ObjectId): Promise<Member> {
		console.log('Query: getMyProfile');
		return await this.memberService.getMyProfile(memberId);
	}

	@UseGuards(WithoutGuard)
	@Query(() => Member)
	public async getMember(@Args('memberId') input: string, @AuthMember('_id') memberId: ObjectId): Promise<Member> {
		console.log('Query: getMember');
		const targetId = shapeIntoMongoObjectId(input);
		return await this.memberService.getMember(memberId, targetId);
	}

	// ADMIN
	// Authorization: ADMIN
	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Query(() => Members)
	public async getAllMembersByAdmin(@Args('input') input: MembersInquiry): Promise<Members> {
		console.log('Query: getAllMembersByAdmin');
		return await this.memberService.getAllMembersByAdmin(input);
	}

	// Authorization: ADMIN
	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Mutation(() => Member)
	public async updateMemberByAdmin(@Args('input') input: MemberUpdateByAdmin): Promise<Member> {
		console.log('Mutation: updateMemberByAdmin');
		input._id = shapeIntoMongoObjectId(input._id);
		return await this.memberService.updateMemberByAdmin(input);
	}

	// Image Uploader

	@UseGuards(AuthGuard)
	@Mutation(() => String)
	public async imageUploader(
		@Args({ name: 'file', type: () => GraphQLUpload })
		{ createReadStream, filename, mimetype }: FileUpload,
		@Args('target') target: string,
	): Promise<string> {
		console.log('Mutation: imageUploader');

		if (!availableUploadTargets.includes(target)) throw new BadRequestException(Message.NOT_ALLOWED_TARGET);
		if (!filename) throw new BadRequestException(Message.UPLOAD_FAILED);
		const validMime = validMimeTypes.includes(mimetype);
		if (!validMime) throw new BadRequestException(Message.PROVIDE_ALLOWED_FORMAT);

		const imageName = getSerialForImage(mimetype);
		const url = `uploads/${target}/${imageName}`;
		const stream = createReadStream();

		const result = await new Promise((resolve, reject) => {
			stream
				.pipe(createWriteStream(url))
				.on('finish', async () => resolve(true))
				.on('error', () => reject(false));
		});
		if (!result) throw new BadRequestException(Message.UPLOAD_FAILED);

		return url;
	}

	@UseGuards(AuthGuard)
	@Mutation(() => [String])
	public async imagesUploader(
		@Args('files', { type: () => [GraphQLUpload] })
		files: Promise<FileUpload>[],
		@Args('target') target: string,
	): Promise<string[]> {
		console.log('Mutation: imagesUploader');

		if (!availableUploadTargets.includes(target)) throw new BadRequestException(Message.NOT_ALLOWED_TARGET);

		const uploadedImages = [];
		const promisedList = files.map(async (img: Promise<FileUpload>, index: number): Promise<void> => {
			try {
				const { mimetype, createReadStream } = await img;

				const validMime = validMimeTypes.includes(mimetype);
				if (!validMime) throw new BadRequestException(Message.PROVIDE_ALLOWED_FORMAT);

				const imageName = getSerialForImage(mimetype);
				const url = `uploads/${target}/${imageName}`;
				const stream = createReadStream();

				const result = await new Promise((resolve, reject) => {
					stream
						.pipe(createWriteStream(url))
						.on('finish', () => resolve(true))
						.on('error', () => reject(false));
				});
				if (!result) throw new BadRequestException(Message.UPLOAD_FAILED);

				uploadedImages[index] = url;
			} catch (err) {
				console.log('Error, file missing!');
			}
		});

		await Promise.all(promisedList);
		return uploadedImages;
	}
}
