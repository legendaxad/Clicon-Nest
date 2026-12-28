import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { MemberService } from './member.service';
import {
	ChangePasswordInput,
	ForgotPasswordInput,
	LoginInput,
	MemberAddressInput,
	MemberInput,
	MembersInquiry,
	ResetPasswordInput,
	VerifyEmailInput,
} from '../../libs/dto/member/member.input';
import { Member, MemberCard, Members } from '../../libs/dto/member/member';
import { UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/guards/auth.guard';
import { AuthMember } from '../auth/decorators/authMember.decorator';
import { ObjectId } from 'mongoose';
import { Roles } from '../auth/decorators/roles.decorator';
import { MemberType } from '../../libs/enums/member.enum';
import { RolesGuard } from '../auth/guards/roles.guard';
import { MemberUpdate, MemberUpdateByAdmin } from '../../libs/dto/member/member.update';
import { shapeIntoMongoObjectId } from '../../libs/config';
import { checkUploadTarget, saveImage } from '../../libs/upload';
import { Limit } from '../auth/decorators/limit.decorator';
import { WithoutGuard } from '../auth/guards/without.guard';
import GraphQLUpload from 'graphql-upload/GraphQLUpload.js';
import { FileUpload } from 'graphql-upload/Upload.js';

@Resolver()
export class MemberResolver {
	constructor(private readonly memberService: MemberService) {}

	@Limit(5)
	@Mutation(() => Member)
	public async signup(@Args('input') input: MemberInput): Promise<Member> {
		console.log('Mutation: signup');
		return await this.memberService.signup(input);
	}

	@Limit(5)
	@Mutation(() => String)
	public async forgotPassword(@Args('input') input: ForgotPasswordInput): Promise<string> {
		console.log('Mutation: forgotPassword');
		return await this.memberService.forgotPassword(input);
	}

	@Limit(10)
	@Mutation(() => Member)
	public async resetPassword(@Args('input') input: ResetPasswordInput): Promise<Member> {
		console.log('Mutation: resetPassword');
		return await this.memberService.resetPassword(input);
	}

	@Limit(10)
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

	@Limit(10)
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
	@Query(() => [MemberCard])
	public async getMyCards(@AuthMember('_id') memberId: ObjectId): Promise<MemberCard[]> {
		console.log('Query: getMyCards');
		return await this.memberService.getMyCards(memberId);
	}

	@UseGuards(AuthGuard)
	@Mutation(() => [MemberCard])
	public async removeMemberCard(
		@Args('cardId') cardId: string,
		@AuthMember('_id') memberId: ObjectId,
	): Promise<MemberCard[]> {
		console.log('Mutation: removeMemberCard');
		return await this.memberService.removeMemberCard(memberId, cardId);
	}

	@Limit(5)
	@UseGuards(AuthGuard)
	@Mutation(() => String)
	public async sendVerifyEmail(@AuthMember('_id') memberId: ObjectId): Promise<string> {
		console.log('Mutation: sendVerifyEmail');
		return await this.memberService.sendVerifyEmail(memberId);
	}

	@Limit(10)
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

	@Limit(30)
	@UseGuards(AuthGuard)
	@Mutation(() => String)
	public async imageUploader(
		@Args({ name: 'file', type: () => GraphQLUpload }) file: FileUpload,
		@Args('target') target: string,
		@AuthMember('memberType') memberType: MemberType,
	): Promise<string> {
		console.log('Mutation: imageUploader');
		checkUploadTarget(target, memberType);
		return await saveImage(file, target);
	}

	@Limit(30)
	@UseGuards(AuthGuard)
	@Mutation(() => [String])
	public async imagesUploader(
		@Args('files', { type: () => [GraphQLUpload] }) files: Promise<FileUpload>[],
		@Args('target') target: string,
		@AuthMember('memberType') memberType: MemberType,
	): Promise<string[]> {
		console.log('Mutation: imagesUploader');
		checkUploadTarget(target, memberType);
		return await Promise.all(files.map(async (file) => await saveImage(await file, target)));
	}
}
