import { Field, InputType } from '@nestjs/graphql';
import { IsEmail, IsNotEmpty, Length } from 'class-validator';
import { ObjectId } from 'mongoose';

@InputType()
export class NewsletterInput {
	@IsNotEmpty()
	@IsEmail()
	@Length(5, 100)
	@Field(() => String)
	newsletterEmail: string;

	memberId?: ObjectId;
}
