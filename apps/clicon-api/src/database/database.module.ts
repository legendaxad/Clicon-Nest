import { Module } from '@nestjs/common';
import { InjectConnection, MongooseModule } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { Connection } from 'mongoose';

@Module({
	imports: [
		MongooseModule.forRootAsync({
			inject: [ConfigService],
			useFactory: (config: ConfigService) => ({
				uri: config.get('NODE_ENV') === 'production' ? config.get('MONGO_PROD') : config.get('MONGO_DEV'),
			}),
		}),
	],

	exports: [MongooseModule],
})
export class DatabaseModule {
	constructor(@InjectConnection() private readonly connection: Connection) {
		if (connection.readyState === 1) {
			console.log(
				`Mongo is connected into  ${process.env.NODE_ENV === 'production' ? 'production' : 'development'} db`,
			);
		} else {
			console.log(`DB is not connected !`);
		}
	}
}
