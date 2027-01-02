import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { LoggingInterceptor } from './libs/interceptor/Logging.interceptor';
import graphqlUploadExpress from 'graphql-upload/graphqlUploadExpress.js';
import * as express from 'express';
import { WsAdapter } from '@nestjs/platform-ws';
import { mkdirSync } from 'fs';
import { availableUploadTargets } from './libs/config';

const securityHeaders = (req: express.Request, res: express.Response, next: express.NextFunction) => {
	res.setHeader('X-Content-Type-Options', 'nosniff');
	res.setHeader('X-Frame-Options', 'DENY');
	res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
	next();
};

async function bootstrap() {
	availableUploadTargets.forEach((target: string) => mkdirSync(`./uploads/${target}`, { recursive: true }));

	/** rawBody: the payment webhook checks its signature against the untouched body **/
	const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
	/** one Nginx stands in front in production, so the real visitor address comes from its header **/
	app.set('trust proxy', 1);
	app.disable('x-powered-by');
	app.use(securityHeaders);
	app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
	app.useGlobalInterceptors(new LoggingInterceptor());
	/** production: only the sites in CORS_ORIGINS (comma separated), development: any origin **/
	const corsOrigins = process.env.CORS_ORIGINS?.split(',')
		.map((ele) => ele.trim())
		.filter(Boolean);
	if (process.env.NODE_ENV === 'production' && !corsOrigins?.length)
		console.warn('CORS_ORIGINS is empty: every site can call this API');
	app.enableCors({ origin: corsOrigins?.length ? corsOrigins : true, credentials: true });
	app.use(graphqlUploadExpress({ maxFileSize: 15000000, maxFiles: 10 }));
	/** pictures get a new name on every upload, so browsers may keep them **/
	app.use('/uploads', express.static('./uploads', { maxAge: '7d' }));
	/** the chat on /chat; GraphQL subscriptions keep their own socket on /graphql **/
	app.useWebSocketAdapter(new WsAdapter(app));
	await app.listen(process.env.PORT_API ?? 3007);
	console.log(`Application is running on: ${await app.getUrl()}`);
}
bootstrap();
