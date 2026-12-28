import { Field, Float, ObjectType } from '@nestjs/graphql';
import { ObjectId } from 'mongoose';
import { AlertType } from '../../enums/notification.enum';
import { Product } from '../product/product';

@ObjectType()
export class Alert {
	@Field(() => String)
	_id: ObjectId;

	@Field(() => AlertType)
	alertType: AlertType;

	@Field(() => Float, { nullable: true })
	alertPrice?: number;

	@Field(() => String)
	productId: ObjectId;

	memberId: ObjectId;

	@Field(() => Date)
	createdAt: Date;

	/** from aggregation **/

	@Field(() => Product, { nullable: true })
	productData?: Product;
}
