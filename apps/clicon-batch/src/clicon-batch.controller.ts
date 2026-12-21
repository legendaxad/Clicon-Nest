import { Controller, Get } from '@nestjs/common';
import { CliconBatchService } from './clicon-batch.service';

@Controller()
export class CliconBatchController {
	constructor(private readonly cliconBatchService: CliconBatchService) {}

	@Get()
	getHello(): string {
		return this.cliconBatchService.getHello();
	}
}
