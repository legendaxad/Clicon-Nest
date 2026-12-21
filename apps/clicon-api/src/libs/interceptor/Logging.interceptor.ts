import { Injectable, NestInterceptor, ExecutionContext, CallHandler, Logger } from '@nestjs/common';
import { GqlContextType, GqlExecutionContext } from '@nestjs/graphql';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
	private readonly logger: Logger = new Logger();
	public intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
		const recordTime = Date.now();

		const requestType = context.getType<GqlContextType>();
		if (requestType === 'http') {
			/* (1) Print Request */
			const request = context.switchToHttp().getRequest();
			this.logger.log(`REST-API ${request.method} ${request.originalUrl}`, 'REQUEST');
			/* (2) Errors handling via global filter */
			/* (3) No Errors, giving Response below */
			return next.handle().pipe(
				tap((context) => {
					const responseTime = Date.now() - recordTime;
					this.logger.log(`${this.stringify(context)} - ${responseTime}ms \n\n`, 'RESPONSE');
				}),
			);
		} else if (requestType === 'graphql') {
			/* (1) Print Request */
			const gqlContext = GqlExecutionContext.create(context);
			const info = gqlContext.getInfo();
			if (info?.operation?.operation === 'subscription') {
				// websocket: there is no body and the result is a stream, so only the field name is logged
				this.logger.log(`GraphQL-WS subscribe ${info.fieldName}`, 'REQUEST');
				return next.handle();
			}
			this.logger.log(`GraphQL-API ${this.hidePasswords(gqlContext.getContext().req.body).slice(0, 75)} `, 'REQUEST');
			/* (2) Errors handling via GraphQL */
			/* (3) No Errors, giving Response below */
			return next.handle().pipe(
				tap((context) => {
					const responseTime = Date.now() - recordTime;
					this.logger.log(`${this.stringify(context)} - ${responseTime}ms \n\n`, 'RESPONSE');
				}),
			);
		}
		return next.handle();
	}

	private stringify(context: any): string {
		return JSON.stringify(context)?.slice(0, 75);
	}

	/** passwords never reach the logs (in variables or inline in the query) **/
	private hidePasswords(body: any): string {
		return JSON.stringify(body ?? {}).replace(/([Pp]assword\\?"?\s*:\s*\\?")[^"\\]*/g, '$1***');
	}
}
