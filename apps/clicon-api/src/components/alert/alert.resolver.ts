import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { ObjectId } from 'mongoose';
import { AlertService } from './alert.service';
import { Alert } from '../../libs/dto/alert/alert';
import { AlertInput } from '../../libs/dto/alert/alert.input';
import { AuthGuard } from '../auth/guards/auth.guard';
import { AuthMember } from '../auth/decorators/authMember.decorator';
import { shapeIntoMongoObjectId } from '../../libs/config';

@Resolver()
export class AlertResolver {
	constructor(private readonly alertService: AlertService) {}

	@UseGuards(AuthGuard)
	@Mutation(() => Alert)
	public async createAlert(@Args('input') input: AlertInput, @AuthMember('_id') memberId: ObjectId): Promise<Alert> {
		console.log('Mutation: createAlert');
		input.memberId = memberId;
		input.productId = shapeIntoMongoObjectId(input.productId);
		return await this.alertService.createAlert(input);
	}

	@UseGuards(AuthGuard)
	@Mutation(() => Alert)
	public async removeAlert(@Args('alertId') input: string, @AuthMember('_id') memberId: ObjectId): Promise<Alert> {
		console.log('Mutation: removeAlert');
		const alertId = shapeIntoMongoObjectId(input);
		return await this.alertService.removeAlert(memberId, alertId);
	}

	@UseGuards(AuthGuard)
	@Query(() => [Alert])
	public async getMyAlerts(@AuthMember('_id') memberId: ObjectId): Promise<Alert[]> {
		console.log('Query: getMyAlerts');
		return await this.alertService.getMyAlerts(memberId);
	}
}
