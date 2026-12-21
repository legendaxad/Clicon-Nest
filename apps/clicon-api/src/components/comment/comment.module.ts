import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import CommentSchema from '../../schemas/Comment.model';
import { AuthModule } from '../auth/auth.module';
import { BoardArticleModule } from '../board-article/board-article.module';
import { CommentResolver } from './comment.resolver';
import { CommentService } from './comment.service';

@Module({
	imports: [MongooseModule.forFeature([{ name: 'Comment', schema: CommentSchema }]), AuthModule, BoardArticleModule],
	providers: [CommentResolver, CommentService],
})
export class CommentModule {}
