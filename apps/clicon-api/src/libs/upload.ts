import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { createWriteStream } from 'fs';
import { open, unlink } from 'fs/promises';
import { pipeline } from 'stream/promises';
import { FileUpload } from 'graphql-upload/Upload.js';
import { getSerialForImage, uploadTargetRoles, validMimeTypes } from './config';
import { Message } from './enums/common.enum';
import { MemberType } from './enums/member.enum';

export const checkUploadTarget = (target: string, memberType: MemberType): void => {
	const roles = Object.prototype.hasOwnProperty.call(uploadTargetRoles, target) ? uploadTargetRoles[target] : null;
	if (!roles) throw new BadRequestException(Message.NOT_ALLOWED_TARGET);
	if (!roles.includes(memberType)) throw new ForbiddenException(Message.ONLY_SPECIFIC_ROLES_ALLOWED);
};

/** the browser only claims a type, the first bytes of the file prove it **/
export const isRealImage = (head: Buffer, mimetype: string): boolean => {
	if (mimetype === 'image/png') return head.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
	if (mimetype === 'image/webp') {
		return head.subarray(0, 4).toString('latin1') === 'RIFF' && head.subarray(8, 12).toString('latin1') === 'WEBP';
	}
	return head.subarray(0, 3).toString('hex') === 'ffd8ff';
};

export const saveImage = async (file: FileUpload, target: string): Promise<string> => {
	const { createReadStream, filename, mimetype } = file;
	if (!filename) throw new BadRequestException(Message.UPLOAD_FAILED);
	if (!validMimeTypes.includes(mimetype)) throw new BadRequestException(Message.PROVIDE_ALLOWED_FORMAT);

	const url = `uploads/${target}/${getSerialForImage(mimetype)}`;
	try {
		await pipeline(createReadStream(), createWriteStream(url));
	} catch (err) {
		console.log('Error, saveImage:', err instanceof Error ? err.message : err);
		await unlink(url).catch(() => null);
		throw new BadRequestException(Message.UPLOAD_FAILED);
	}

	const handle = await open(url, 'r');
	const { buffer } = await handle.read(Buffer.alloc(12), 0, 12, 0);
	await handle.close();
	if (!isRealImage(buffer, mimetype)) {
		await unlink(url).catch(() => null);
		throw new BadRequestException(Message.PROVIDE_ALLOWED_FORMAT);
	}
	return url;
};
