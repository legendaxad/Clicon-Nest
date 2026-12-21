import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId } from 'mongoose';
import { createHash, randomInt, timingSafeEqual } from 'crypto';
import moment from 'moment';
import { CodeType } from '../../libs/enums/code.enum';
import { Message } from '../../libs/enums/common.enum';
import { CODE_MAX_ATTEMPTS, CODE_MINUTES, CODE_RESEND_SECONDS } from '../../libs/config';
import { T } from '../../libs/types/common';

@Injectable()
export class CodeService {
	constructor(@InjectModel('Code') private readonly codeModel: Model<T>) {}

	/** makes a new 6 digit code; only its hash is saved, so a database leak shows no codes **/
	public async createCode(memberId: ObjectId, codeType: CodeType): Promise<string> {
		const exist = await this.codeModel.findOne({ memberId: memberId, codeType: codeType }).lean().exec();
		if (exist && moment().diff(moment(exist.createdAt), 'seconds') < CODE_RESEND_SECONDS) {
			throw new BadRequestException(Message.WAIT_BEFORE_RESEND);
		}

		const code = String(randomInt(0, 1000000)).padStart(6, '0');
		await this.codeModel.deleteMany({ memberId: memberId, codeType: codeType }).exec();
		await this.codeModel.create({
			memberId: memberId,
			codeType: codeType,
			codeHash: this.hashCode(code),
			expiresAt: moment().add(CODE_MINUTES, 'minutes').toDate(),
		});
		return code;
	}

	/** checks the code and removes it once it is used, so every code works only one time **/
	public async useCode(memberId: ObjectId, codeType: CodeType, code: string): Promise<void> {
		const exist = await this.codeModel.findOne({ memberId: memberId, codeType: codeType }).exec();
		if (!exist) throw new BadRequestException(Message.WRONG_CODE);
		if (exist.expiresAt < new Date()) {
			await exist.deleteOne();
			throw new BadRequestException(Message.CODE_EXPIRED);
		}
		if (exist.codeAttempts >= CODE_MAX_ATTEMPTS) throw new BadRequestException(Message.TOO_MANY_ATTEMPTS);

		const given = Buffer.from(this.hashCode(code));
		const saved = Buffer.from(exist.codeHash);
		if (given.length !== saved.length || !timingSafeEqual(given, saved)) {
			await this.codeModel.updateOne({ _id: exist._id }, { $inc: { codeAttempts: 1 } }).exec();
			const left = CODE_MAX_ATTEMPTS - exist.codeAttempts - 1;
			throw new BadRequestException(left > 0 ? Message.WRONG_CODE : Message.TOO_MANY_ATTEMPTS);
		}

		await exist.deleteOne();
	}

	private hashCode(code: string): string {
		return createHash('sha256').update(code).digest('hex');
	}
}
