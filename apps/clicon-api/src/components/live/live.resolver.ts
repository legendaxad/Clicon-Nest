import { Args, Resolver, Subscription } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { LiveEvent, LiveService } from './live.service';
import { LiveActivity, ProductStock } from '../../libs/dto/live/live';
import { Order } from '../../libs/dto/order/order';
import { StoreFollowers } from '../../libs/dto/follow/follow';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { MemberType } from '../../libs/enums/member.enum';
import { T } from '../../libs/types/common';

const authMemberId = (context: T): string => String(context?.req?.body?.authMember?._id ?? '');

@Resolver()
export class LiveResolver {
	constructor(private readonly liveService: LiveService) {}

	@Subscription(() => LiveActivity)
	public liveActivity() {
		console.log('Subscription: liveActivity');
		return this.liveService.asyncIterator<LiveActivity>(LiveEvent.LIVE_ACTIVITY);
	}

	@Subscription(() => ProductStock, {
		filter: (payload: T, variables: T) => String(payload[LiveEvent.PRODUCT_STOCK]._id) === variables.productId,
	})
	public productStockChanged(@Args('productId') productId: string) {
		console.log('Subscription: productStockChanged', productId);
		return this.liveService.asyncIterator<ProductStock>(LiveEvent.PRODUCT_STOCK);
	}

	/** follower count on the store page and next to "Sold by" **/
	@Subscription(() => StoreFollowers, {
		filter: (payload: T, variables: T) => String(payload[LiveEvent.STORE_FOLLOWERS]._id) === variables.storeId,
		resolve: (payload: T) => ({ ...payload[LiveEvent.STORE_FOLLOWERS], meFollowed: null }),
	})
	public storeFollowersChanged(@Args('storeId') storeId: string) {
		console.log('Subscription: storeFollowersChanged', storeId);
		return this.liveService.asyncIterator<StoreFollowers>(LiveEvent.STORE_FOLLOWERS);
	}

	@UseGuards(AuthGuard)
	@Subscription(() => Order, {
		filter: (payload: T, _variables: T, context: T) =>
			String(payload[LiveEvent.ORDER_STATUS].memberId) === authMemberId(context),
	})
	public orderStatusChanged() {
		console.log('Subscription: orderStatusChanged');
		return this.liveService.asyncIterator<Order>(LiveEvent.ORDER_STATUS);
	}

	@Roles(MemberType.SELLER)
	@UseGuards(RolesGuard)
	@Subscription(() => Order, {
		filter: (payload: T, _variables: T, context: T) =>
			String(payload[LiveEvent.SELLER_ORDER].sellerId) === authMemberId(context),
	})
	public sellerOrderArrived() {
		console.log('Subscription: sellerOrderArrived');
		return this.liveService.asyncIterator<Order>(LiveEvent.SELLER_ORDER);
	}
}
