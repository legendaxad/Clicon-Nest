import { ASTVisitor, FragmentDefinitionNode, GraphQLError, Kind, SelectionSetNode, ValidationContext } from 'graphql';
import { Message } from './enums/common.enum';

/** validation rule: stops queries that nest further than the website ever needs **/
export const depthLimit = (maxDepth: number) => {
	return (context: ValidationContext): ASTVisitor => {
		const fragments: Record<string, FragmentDefinitionNode> = {};
		context.getDocument().definitions.forEach((ele) => {
			if (ele.kind === Kind.FRAGMENT_DEFINITION) fragments[ele.name.value] = ele;
		});

		const getDepth = (selectionSet: SelectionSetNode | undefined, visited: string[]): number => {
			if (!selectionSet) return 0;
			return Math.max(
				0,
				...selectionSet.selections.map((ele) => {
					if (ele.kind === Kind.FIELD) {
						return ele.name.value.startsWith('__') ? 0 : 1 + getDepth(ele.selectionSet, visited);
					}
					if (ele.kind === Kind.INLINE_FRAGMENT) return getDepth(ele.selectionSet, visited);
					const name = ele.name.value;
					return visited.includes(name) ? 0 : getDepth(fragments[name]?.selectionSet, [...visited, name]);
				}),
			);
		};

		return {
			OperationDefinition(node) {
				if (getDepth(node.selectionSet, []) > maxDepth) {
					context.reportError(new GraphQLError(Message.QUERY_TOO_DEEP, { nodes: [node] }));
				}
			},
		};
	};
};
