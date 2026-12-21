import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { LoggingInterceptor } from './libs/interceptor/Logging.interceptor';
import { graphqlUploadExpress } from 'graphql-upload';
import * as express from 'express';
import { mkdirSync } from 'fs';
import { availableUploadTargets } from './libs/config';

async function bootstrap() {
	availableUploadTargets.forEach((target: string) => mkdirSync(`./uploads/${target}`, { recursive: true }));

	const app = await NestFactory.create(AppModule);
	app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
	app.useGlobalInterceptors(new LoggingInterceptor());
	app.enableCors({ origin: true, credentials: true });
	app.use(graphqlUploadExpress({ maxFileSize: 15000000, maxFiles: 10 }));
	app.use('/uploads', express.static('./uploads'));
	await app.listen(process.env.PORT_API ?? 3007);
	console.log(`Application is running on: ${await app.getUrl()}`);
}
bootstrap();
