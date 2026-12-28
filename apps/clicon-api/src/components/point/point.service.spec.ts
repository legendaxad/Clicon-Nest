import { PointService } from './point.service';
import { PointType } from '../../libs/enums/point.enum';
import { mockQuery } from '../../libs/test/mockQuery';

describe('PointService', () => {
	const order = {
		_id: 'orderId',
		orderCode: '1',
		memberId: 'buyer',
		orderTotal: 110.5,
		orderShipping: 10,
		orderPoints: 300,
	};
	let memberModel: any, historyModel: any, pointService: PointService;

	beforeEach(() => {
		memberModel = { updateOne: jest.fn(() => mockQuery({ modifiedCount: 1 })) };
		historyModel = { create: jest.fn().mockResolvedValue({}), findOne: jest.fn(() => mockQuery(null)) };
		pointService = new PointService(memberModel, historyModel);
	});

	it('gives one point per dollar, without the shipping', async () => {
		await pointService.earnPoints(order);

		expect(historyModel.create.mock.calls[0][0]).toMatchObject({ pointType: PointType.EARNED, pointAmount: 100 });
		expect(memberModel.updateOne.mock.calls[0][1]).toEqual({ $inc: { memberPoints: 100 } });
	});

	it('gives the points of one order only once', async () => {
		historyModel.create.mockRejectedValue({ code: 11000 });
		await pointService.earnPoints(order);

		expect(memberModel.updateOne).not.toHaveBeenCalled();
	});

	it('returns spent points and takes earned points away when the order is cancelled', async () => {
		historyModel.findOne.mockReturnValue(mockQuery({ pointAmount: 100 }));
		await pointService.settleCancelled(order);

		expect(historyModel.create.mock.calls.map(([ele]: any) => [ele.pointType, ele.pointAmount])).toEqual([
			[PointType.RETURNED, 300],
			[PointType.REVOKED, -100],
		]);
		expect(memberModel.updateOne).toHaveBeenCalledTimes(2);
	});

	it('spends points only when the balance is high enough', async () => {
		memberModel.updateOne.mockReturnValue(mockQuery({ modifiedCount: 0 }));

		expect(await pointService.takePoints('buyer' as any, 500)).toBe(false);
		expect(memberModel.updateOne.mock.calls[0][0].memberPoints).toEqual({ $gte: 500 });
	});
});
