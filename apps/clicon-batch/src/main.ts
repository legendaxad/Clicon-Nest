import { NestFactory } from '@nestjs/core';
import { CliconBatchModule } from './clicon-batch.module';

async function bootstrap() {
	const app = await NestFactory.create(CliconBatchModule);
	await app.listen(process.env.PORT_BATCH ?? 3008);
	console.log(`Batch server is running on: ${await app.getUrl()}`);
}
bootstrap();
