import { ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Message } from '../../../libs/enums/common.enum';

/** counts requests per IP address and operation; used with the @Limit() decorator **/
@Injectable()
export class LimitGuard extends ThrottlerGuard {
	protected getRequestResponse(context: ExecutionContext) {
		const req = GqlExecutionContext.create(context).getContext().req;
		return { req: req, res: req.res };
	}

	protected async throwThrottlingException(): Promise<void> {
		throw new HttpException(Message.TOO_MANY_REQUESTS, HttpStatus.TOO_MANY_REQUESTS);
	}
}
