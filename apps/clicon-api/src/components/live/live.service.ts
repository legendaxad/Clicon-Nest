import { Injectable } from '@nestjs/common';
import { PubSub } from 'graphql-subscriptions';
import { LiveActivity, ProductStock } from '../../libs/dto/live/live';
import { Order } from '../../libs/dto/order/order';
import { StoreFollowers } from '../../libs/dto/follow/follow';

export enum LiveEvent {
	LIVE_ACTIVITY = 'liveActivity',
	PRODUCT_STOCK = 'productStockChanged',
	ORDER_STATUS = 'orderStatusChanged',
	SELLER_ORDER = 'sellerOrderArrived',
	STORE_FOLLOWERS = 'storeFollowersChanged',
}

/** in-memory pub/sub: fine for one API process, swap for a Redis PubSub when it runs on many **/
@Injectable()
export class LiveService {
	private readonly pubSub = new PubSub();

	public asyncIterator<T>(event: LiveEvent): AsyncIterator<T> {
		return this.pubSub.asyncIterator<T>(event);
	}

	public async publishActivity(activity: LiveActivity): Promise<void> {
		await this.pubSub.publish(LiveEvent.LIVE_ACTIVITY, { [LiveEvent.LIVE_ACTIVITY]: activity });
	}

	public async publishStock(stock: ProductStock): Promise<void> {
		await this.pubSub.publish(LiveEvent.PRODUCT_STOCK, { [LiveEvent.PRODUCT_STOCK]: stock });
	}

	public async publishOrderStatus(order: Order): Promise<void> {
		await this.pubSub.publish(LiveEvent.ORDER_STATUS, { [LiveEvent.ORDER_STATUS]: order });
	}

	public async publishSellerOrder(order: Order): Promise<void> {
		await this.pubSub.publish(LiveEvent.SELLER_ORDER, { [LiveEvent.SELLER_ORDER]: order });
	}

	public async publishStoreFollowers(store: StoreFollowers): Promise<void> {
		await this.pubSub.publish(LiveEvent.STORE_FOLLOWERS, { [LiveEvent.STORE_FOLLOWERS]: store });
	}
}
