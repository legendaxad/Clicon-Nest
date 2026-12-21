import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from '@nestjs/config';
import { GraphQLModule } from '@nestjs/graphql';
import { ApolloDriver } from '@nestjs/apollo';
import { AppResolver } from './app.resolvers';
import { ComponentsModule } from './components/components.module';
import { DatabaseModule } from './database/database.module';
import { T } from './libs/types/common';

@Module({
	imports: [
		ConfigModule.forRoot({ isGlobal: true }),
		GraphQLModule.forRoot({
			driver: ApolloDriver,
			playground: process.env.NODE_ENV !== 'production',
			uploads: false,
			autoSchemaFile: true,
			/** live order status, stock and activity (graphql-ws, same /graphql path) **/
			subscriptions: {
				'graphql-ws': true,
			},
			/** http requests bring req, websocket ones bring connectionParams: guards read req.headers in both **/
			context: ({ req, connectionParams }: T) => {
				if (req) return { req };
				const headers = connectionParams?.headers ?? connectionParams ?? {};
				const authorization = headers.Authorization ?? headers.authorization;
				return { req: { headers: { authorization }, body: {} } };
			},
			formatError: (error: T) => {
				console.log(error?.message);
				const message =
					error?.extensions?.originalError?.message ||
					error?.extensions?.exception?.response?.message ||
					error?.extensions?.response?.message ||
					error?.message;
				const graphQLFormattedError = {
					message: Array.isArray(message) ? message.join(', ') : message,
					extensions: {
						code: error?.extensions?.code,
					},
				};
				return graphQLFormattedError;
			},
		}),
		ComponentsModule,
		DatabaseModule,
	],
	controllers: [AppController],
	providers: [AppService, AppResolver],
})
export class AppModule {}
