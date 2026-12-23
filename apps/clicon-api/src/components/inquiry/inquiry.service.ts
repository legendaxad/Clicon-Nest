import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Inquiries, Inquiry } from '../../libs/dto/inquiry/inquiry';
import { AllInquiriesInquiry, InquiryInput, InquiryUpdateByAdmin } from '../../libs/dto/inquiry/inquiry.input';
import { Message } from '../../libs/enums/common.enum';
import { T } from '../../libs/types/common';

@Injectable()
export class InquiryService {
	constructor(@InjectModel('Inquiry') private readonly inquiryModel: Model<Inquiry>) {}

	public async createInquiry(input: InquiryInput): Promise<Inquiry> {
		input.inquiryName = input.inquiryName.trim();
		input.inquirySubject = input.inquirySubject.trim();
		input.inquiryMessage = input.inquiryMessage.trim();
		return await this.inquiryModel.create(input);
	}

	public async getAllInquiriesByAdmin(input: AllInquiriesInquiry): Promise<Inquiries> {
		const match: T = {};
		if (input.search.inquiryStatus) match.inquiryStatus = input.search.inquiryStatus;

		const result = await this.inquiryModel
			.aggregate([
				{ $match: match },
				{ $sort: { createdAt: -1 } },
				{
					$facet: {
						list: [{ $skip: (input.page - 1) * input.limit }, { $limit: input.limit }],
						metaCounter: [{ $count: 'total' }],
					},
				},
			])
			.exec();
		return result[0];
	}

	public async updateInquiryByAdmin(input: InquiryUpdateByAdmin): Promise<Inquiry> {
		const result: Inquiry = await this.inquiryModel
			.findByIdAndUpdate(input._id, { inquiryStatus: input.inquiryStatus }, { returnDocument: 'after' })
			.exec();
		if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);
		return result;
	}
}
