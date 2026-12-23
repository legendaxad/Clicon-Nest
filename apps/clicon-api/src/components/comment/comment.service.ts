import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId } from 'mongoose';
import { Comment, Comments } from '../../libs/dto/comment/comment';
import { CommentInput, CommentsInquiry } from '../../libs/dto/comment/comment.input';
import { CommentUpdate } from '../../libs/dto/comment/comment.update';
import { CommentGroup, CommentStatus } from '../../libs/enums/comment.enum';
import { Message } from '../../libs/enums/common.enum';
import { T } from '../../libs/types/common';
import { lookupMember, shapeIntoMongoObjectId } from '../../libs/config';
import { BoardArticleService } from '../board-article/board-article.service';

@Injectable()
export class CommentService {
	constructor(
		@InjectModel('Comment') private readonly commentModel: Model<Comment>,
		private boardArticleService: BoardArticleService,
	) {}

	public async createComment(memberId: ObjectId, input: CommentInput): Promise<Comment> {
		input.memberId = memberId;
		input.commentRefId = shapeIntoMongoObjectId(input.commentRefId);
		input.commentContent = input.commentContent.trim();
		// the target must exist and be active (throws NO_DATA_FOUND otherwise)
		if (input.commentGroup === CommentGroup.ARTICLE) {
			await this.boardArticleService.getBoardArticle(null, input.commentRefId);
		}

		let result: Comment;
		try {
			result = await this.commentModel.create(input);
		} catch (err) {
			console.log('Error, Service.model:', err instanceof Error ? err.message : err);
			throw new BadRequestException(Message.CREATE_FAILED);
		}

		if (input.commentGroup === CommentGroup.ARTICLE) {
			await this.boardArticleService.boardArticleStatsEditor({
				_id: input.commentRefId,
				targetKey: 'articleComments',
				modifier: 1,
			});
		}
		return result;
	}

	/** the writer edits the text, or sets DELETE to remove their own comment **/
	public async updateComment(memberId: ObjectId, input: CommentUpdate): Promise<Comment> {
		const search: T = { _id: input._id, memberId: memberId, commentStatus: CommentStatus.ACTIVE };
		if (input.commentContent) input.commentContent = input.commentContent.trim();

		const result: Comment = await this.commentModel.findOneAndUpdate(search, input, { returnDocument: 'after' }).exec();
		if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);

		if (input.commentStatus === CommentStatus.DELETE && result.commentGroup === CommentGroup.ARTICLE) {
			await this.boardArticleService.boardArticleStatsEditor({
				_id: result.commentRefId,
				targetKey: 'articleComments',
				modifier: -1,
			});
		}
		return result;
	}

	public async getComments(input: CommentsInquiry): Promise<Comments> {
		const { commentRefId } = input.search;
		const match: T = { commentRefId: shapeIntoMongoObjectId(commentRefId), commentStatus: CommentStatus.ACTIVE };

		const result: Comments[] = await this.commentModel
			.aggregate([
				{ $match: match },
				{ $sort: { createdAt: -1 } },
				{
					$facet: {
						list: [
							{ $skip: (input.page - 1) * input.limit },
							{ $limit: input.limit },
							lookupMember,
							{ $unwind: '$memberData' },
						],
						metaCounter: [{ $count: 'total' }],
					},
				},
			])
			.exec();
		if (!result.length) throw new InternalServerErrorException(Message.NO_DATA_FOUND);

		return result[0];
	}

	public async removeCommentByAdmin(commentId: ObjectId): Promise<Comment> {
		const result: Comment = await this.commentModel.findByIdAndDelete(commentId).exec();
		if (!result) throw new InternalServerErrorException(Message.REMOVE_FAILED);

		if (result.commentStatus === CommentStatus.ACTIVE && result.commentGroup === CommentGroup.ARTICLE) {
			await this.boardArticleService.boardArticleStatsEditor({
				_id: result.commentRefId,
				targetKey: 'articleComments',
				modifier: -1,
			});
		}
		return result;
	}
}
