import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { AuthService } from '../auth.service';

@Injectable()
export class WithoutGuard implements CanActivate {
	constructor(private authService: AuthService) {}

	async canActivate(context: ExecutionContext | any): Promise<boolean> {
		console.info('--- @guard() Authentication [WithoutGuard] ---');

		if (context.contextType === 'graphql') {
			const request = context.getArgByIndex(2).req,
				bearerToken = request.headers.authorization;

			const token = bearerToken?.split(' ')[1];
			request.body.authMember = token ? await this.authService.getAuthMember(token) : null;

			console.log('memberEmail[without] =>', request.body.authMember?.memberEmail ?? 'none');
			return true;
		}

		// description => http, rpc, gprs and etc are ignored
	}
}
