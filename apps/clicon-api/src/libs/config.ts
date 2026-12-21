import { ObjectId } from 'bson';
import { v4 as uuidv4 } from 'uuid';
import * as path from 'path';

export const availableMemberSorts = ['createdAt', 'updatedAt', 'memberOrders', 'memberReviews', 'memberSales'];

export const shapeIntoMongoObjectId = (target: any) => {
	return typeof target === 'string' ? new ObjectId(target) : target;
};

/** escapes user text before it goes into a RegExp search **/
export const escapeRegex = (text: string): string => {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

/** IMAGE UPLOADER **/
export const availableUploadTargets = ['member', 'store', 'product', 'category', 'article'];
export const validMimeTypes = ['image/png', 'image/jpg', 'image/jpeg', 'image/webp'];
export const getSerialForImage = (filename: string) => {
	const ext = path.parse(filename).ext;
	return uuidv4() + ext;
};
