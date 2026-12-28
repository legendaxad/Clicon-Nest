import { checkUploadTarget, isRealImage } from './upload';
import { depthLimit } from './depth-limit';
import { buildSchema, parse, validate } from 'graphql';
import { MemberType } from './enums/member.enum';

describe('uploads', () => {
	it('knows a picture by its first bytes, not by its name', () => {
		expect(isRealImage(Buffer.from('ffd8ffe000104a464946', 'hex'), 'image/jpeg')).toBe(true);
		expect(isRealImage(Buffer.from('<html><script>'), 'image/jpeg')).toBe(false);
		expect(isRealImage(Buffer.from('ffd8ffe000104a464946', 'hex'), 'image/png')).toBe(false);
	});

	it.each([
		['product', MemberType.SELLER, true],
		['product', MemberType.USER, false],
		['category', MemberType.SELLER, false],
		['../secrets', MemberType.ADMIN, false],
		['constructor', MemberType.ADMIN, false],
	])('upload to %s as %s: %s', (target, memberType, allowed) => {
		const check = () => checkUploadTarget(target, memberType);
		if (allowed) expect(check).not.toThrow();
		else expect(check).toThrow();
	});
});

describe('depthLimit', () => {
	const schema = buildSchema('type Query { me: Member } type Member { name: String friend: Member }');
	const check = (query: string) => validate(schema, parse(query), [depthLimit(3)]);

	it('allows normal queries and stops nested ones, also through fragments', () => {
		expect(check('{ me { friend { name } } }')).toHaveLength(0);
		expect(check('{ me { friend { friend { name } } } }')).toHaveLength(1);
		expect(check('{ me { ...F } } fragment F on Member { friend { friend { name } } }')).toHaveLength(1);
	});
});
