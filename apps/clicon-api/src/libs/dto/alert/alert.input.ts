import { Field, InputType } from '@nestjs/graphql';
import { IsMongoId, IsNotEmpty } from 'class-validator';
import { ObjectId } from 'mongoose';
import { AlertType } from '../../enums/notification.enum';

@InputType()
export class AlertInput {
	@IsNotEmpty()
	@IsMongoId()
	@Field(() => String)
	productId: ObjectId;

	@IsNotEmpty()
	@Field(() => AlertType)
	alertType: AlertType;

	memberId?: ObjectId;
}
