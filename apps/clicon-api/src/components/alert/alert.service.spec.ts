import { AlertService } from './alert.service';
import { AlertType, NotificationType } from '../../libs/enums/notification.enum';
import { mockQuery } from '../../libs/test/mockQuery';

describe('AlertService', () => {
	const product = { _id: 'p1', productTitle: 'PS5', productPrice: 500, productSalePrice: 450, productStock: 3 };
	const alert = { _id: 'a1', memberId: 'buyer', productId: 'p1', alertType: AlertType.PRICE_DROP, alertPrice: 500 };
	let alertModel: any, notificationService: any, mailService: any, alertService: AlertService;

	beforeEach(() => {
		alertModel = {
			find: jest.fn(() => mockQuery([alert])),
			deleteOne: jest.fn(() => mockQuery({ deletedCount: 1 })),
		};
		notificationService = { createNotification: jest.fn() };
		mailService = { sendNews: jest.fn() };
		alertService = new AlertService(
			alertModel,
			{ findOne: jest.fn(() => mockQuery(product)) } as any,
			{ findById: jest.fn(() => mockQuery({ memberEmail: 'kevin@clicon.com', memberFullName: 'Kevin' })) } as any,
			notificationService,
			mailService,
		);
	});

	it('looks for prices above the price the buyer pays now', async () => {
		await alertService.checkProducts(['p1' as any]);

		expect(alertModel.find.mock.calls[0][0].$or).toEqual([
			{ alertType: AlertType.PRICE_DROP, alertPrice: { $gt: 450 } },
			{ alertType: AlertType.RESTOCK },
		]);
		expect(notificationService.createNotification.mock.calls[0][0]).toMatchObject({
			notificationType: NotificationType.PRICE_DROP,
			notificationPrice: 450,
			receiverId: 'buyer',
		});
		expect(mailService.sendNews).toHaveBeenCalledTimes(1);
	});

	it('stays quiet when another request already sent the alert', async () => {
		alertModel.deleteOne.mockReturnValue(mockQuery({ deletedCount: 0 }));
		await alertService.checkProducts(['p1' as any]);

		expect(notificationService.createNotification).not.toHaveBeenCalled();
	});
});
