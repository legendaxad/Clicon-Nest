import { CouponService } from './coupon.service';
import { CouponType } from '../../libs/enums/coupon.enum';
import { Message } from '../../libs/enums/common.enum';
import { mockQuery } from '../../libs/test/mockQuery';

describe('CouponService.checkCoupon', () => {
	const check = (coupon: any, amount: number) =>
		new CouponService({ findOne: () => mockQuery(coupon) } as any).checkCoupon('save10', amount);
	const base = { couponType: CouponType.PERCENT, couponValue: 10, couponMinAmount: 0, couponMaxUses: 0, couponUsed: 0 };

	it('takes a percent off', async () => {
		expect((await check(base, 59.99)).discount).toBe(6);
	});

	it('never takes off more than the cart costs', async () => {
		const values = Object.values(CouponType).filter((ele) => ele !== CouponType.PERCENT);
		for (const couponType of values)
			expect((await check({ ...base, couponType, couponValue: 50 }, 20)).discount).toBe(20);
	});

	it.each([
		['unknown', null, Message.NO_COUPON],
		['expired', { ...base, couponExpiresAt: new Date(0) }, Message.COUPON_EXPIRED],
		['used up', { ...base, couponMaxUses: 5, couponUsed: 5 }, Message.COUPON_USED_UP],
		['under the minimum', { ...base, couponMinAmount: 100 }, Message.COUPON_MIN_AMOUNT],
	])('refuses a code that is %s', async (_name, coupon, problem) => {
		expect(await check(coupon, 20)).toEqual({ discount: 0, problem });
	});
});
