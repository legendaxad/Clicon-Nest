import { Controller, Get, Logger } from '@nestjs/common';
import { Cron, Timeout } from '@nestjs/schedule';
import { CliconBatchService } from './clicon-batch.service';
import { BATCH_DEALS, BATCH_PRODUCT_RANK, BATCH_STALE_ORDERS } from './lib/config';

@Controller()
export class CliconBatchController {
	private logger: Logger = new Logger('BatchController');

	constructor(private readonly cliconBatchService: CliconBatchService) {}

	@Timeout(1000)
	handleTimeout() {
		this.logger.debug('BATCH SERVER READY!');
	}

	/** every 10 minutes **/
	@Cron('00 */10 * * * *', { name: BATCH_DEALS })
	public async batchDeals() {
		try {
			this.logger['context'] = BATCH_DEALS;
			const total = await this.cliconBatchService.batchDeals();
			this.logger.debug(`EXECUTED! ended deals: ${total}`);
		} catch (err) {
			this.logger.error(err);
		}
	}

	/** every night at 01:00 **/
	@Cron('00 00 01 * * *', { name: BATCH_PRODUCT_RANK })
	public async batchProductRank() {
		try {
			this.logger['context'] = BATCH_PRODUCT_RANK;
			const total = await this.cliconBatchService.batchProductRank();
			this.logger.debug(`EXECUTED! ranked products: ${total}`);
		} catch (err) {
			this.logger.error(err);
		}
	}

	/** every hour **/
	@Cron('00 05 * * * *', { name: BATCH_STALE_ORDERS })
	public async batchStaleOrders() {
		try {
			this.logger['context'] = BATCH_STALE_ORDERS;
			const total = await this.cliconBatchService.batchStaleOrders();
			this.logger.debug(`EXECUTED! cancelled orders: ${total}`);
		} catch (err) {
			this.logger.error(err);
		}
	}

	@Get()
	getHello(): string {
		return this.cliconBatchService.getHello();
	}
}
