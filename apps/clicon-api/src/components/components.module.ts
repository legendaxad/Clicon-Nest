import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { MemberModule } from './member/member.module';
import { CategoryModule } from './category/category.module';
import { ProductModule } from './product/product.module';
import { ViewModule } from './view/view.module';
import { LikeModule } from './like/like.module';
import { CouponModule } from './coupon/coupon.module';
import { OrderModule } from './order/order.module';
import { LiveModule } from './live/live.module';
import { NewsletterModule } from './newsletter/newsletter.module';
import { ReviewModule } from './review/review.module';
import { BoardArticleModule } from './board-article/board-article.module';
import { CommentModule } from './comment/comment.module';
import { InquiryModule } from './inquiry/inquiry.module';
import { StatisticModule } from './statistic/statistic.module';
import { FollowModule } from './follow/follow.module';

@Module({
	imports: [
		AuthModule,
		MemberModule,
		CategoryModule,
		ProductModule,
		ViewModule,
		LikeModule,
		CouponModule,
		OrderModule,
		LiveModule,
		NewsletterModule,
		ReviewModule,
		BoardArticleModule,
		CommentModule,
		InquiryModule,
		StatisticModule,
		FollowModule,
	],
})
export class ComponentsModule {}
