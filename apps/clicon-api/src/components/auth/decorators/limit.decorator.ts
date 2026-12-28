import { applyDecorators, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { LimitGuard } from '../guards/limit.guard';

/** @Limit(10): one visitor can call this operation 10 times per minute **/
export const Limit = (perMinute: number) =>
	applyDecorators(UseGuards(LimitGuard), Throttle({ default: { limit: perMinute, ttl: 60000 } }));
