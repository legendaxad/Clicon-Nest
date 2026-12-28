/** a mongoose query for unit tests: every chained call returns itself, exec() (or await) gives the value **/
export const mockQuery = (value: any) => {
	const query: any = { exec: jest.fn().mockResolvedValue(value) };
	for (const key of ['select', 'lean', 'sort', 'limit']) query[key] = jest.fn().mockReturnValue(query);
	query.then = (resolve: any, reject: any) => query.exec().then(resolve, reject);
	return query;
};
