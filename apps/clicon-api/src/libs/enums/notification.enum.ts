import { registerEnumType } from '@nestjs/graphql';

export enum NotificationType {
	PRICE_DROP = 'PRICE_DROP',
	RESTOCK = 'RESTOCK',
	ORDER_STATUS = 'ORDER_STATUS',
}

registerEnumType(NotificationType, {
	name: 'NotificationType',
});

export enum NotificationStatus {
	WAIT = 'WAIT',
	READ = 'READ',
}

registerEnumType(NotificationStatus, {
	name: 'NotificationStatus',
});

/** what a shopper can ask to be told about **/
export enum AlertType {
	PRICE_DROP = 'PRICE_DROP',
	RESTOCK = 'RESTOCK',
}

registerEnumType(AlertType, {
	name: 'AlertType',
});
