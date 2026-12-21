import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { MemberModule } from './member/member.module';
import { CategoryModule } from './category/category.module';
import { ProductModule } from './product/product.module';
import { ViewModule } from './view/view.module';
import { LikeModule } from './like/like.module';

@Module({
	imports: [AuthModule, MemberModule, CategoryModule, ProductModule, ViewModule, LikeModule],
})
export class ComponentsModule {}
