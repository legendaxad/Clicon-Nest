import { Schema } from 'mongoose';
import { BoardArticleCategory, BoardArticleStatus } from '../libs/enums/board-article.enum';

const BoardArticleSchema = new Schema(
	{
		articleCategory: {
			type: String,
			enum: BoardArticleCategory,
			required: true,
		},

		articleStatus: {
			type: String,
			enum: BoardArticleStatus,
			default: BoardArticleStatus.ACTIVE,
		},

		articleTitle: {
			type: String,
			required: true,
		},

		articleSummary: {
			type: String,
			required: true,
		},

		/** paragraphs split by an empty line **/
		articleContent: {
			type: String,
			required: true,
		},

		articleImage: {
			type: String,
			required: true,
		},

		articleTags: {
			type: [String],
			default: [],
		},

		articleViews: {
			type: Number,
			default: 0,
		},

		articleLikes: {
			type: Number,
			default: 0,
		},

		articleComments: {
			type: Number,
			default: 0,
		},

		memberId: {
			type: Schema.Types.ObjectId,
			required: true,
			ref: 'Member',
		},
	},
	{ timestamps: true, collection: 'boardArticles' },
);

BoardArticleSchema.index({ articleStatus: 1, articleCategory: 1, createdAt: -1 });
BoardArticleSchema.index({ articleTitle: 'text', articleSummary: 'text', articleTags: 'text' });

export default BoardArticleSchema;
