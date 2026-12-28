import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import ProductSchema from '../../schemas/Product.model';
import OrderSchema from '../../schemas/Order.model';
import { AuthModule } from '../auth/auth.module';
import { MemberModule } from '../member/member.module';
import { CategoryModule } from '../category/category.module';
import { ViewModule } from '../view/view.module';
import { LikeModule } from '../like/like.module';
import { LiveModule } from '../live/live.module';
import { AlertModule } from '../alert/alert.module';
import { ProductResolver } from './product.resolver';
import { ProductService } from './product.service';

@Module({
	imports: [
		MongooseModule.forFeature([
			{ name: 'Product', schema: ProductSchema },
			{ name: 'Order', schema: OrderSchema },
		]),
		AuthModule,
		MemberModule,
		CategoryModule,
		ViewModule,
		LikeModule,
		LiveModule,
		AlertModule,
	],
	providers: [ProductResolver, ProductService],
	exports: [ProductService],
})
export class ProductModule {}
