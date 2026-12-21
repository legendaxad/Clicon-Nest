import { Injectable } from '@nestjs/common';

@Injectable()
export class CliconBatchService {
	// cron jobs (expired deals, product rank, unpaid orders) are added in phase 7
	getHello(): string {
		return 'Welcome clicon-batch server!';
	}
}
