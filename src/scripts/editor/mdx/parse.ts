/** Reads MDX the way the site does. Every node keeps its position in the source. */
import type { Expression, Program } from 'estree-jsx';
import type { Nodes, Parents, Root, RootContent } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { mdxFromMarkdown, type MdxJsxFlowElement, type MdxJsxTextElement } from 'mdast-util-mdx';
import { gfm } from 'micromark-extension-gfm';
import { mdxjs } from 'micromark-extension-mdxjs';

export type JsxElement = MdxJsxFlowElement | MdxJsxTextElement;

export const isJsx = (node: Nodes): node is JsxElement => node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement';
export const isExpression = (node: Nodes) => node.type === 'mdxFlowExpression' || node.type === 'mdxTextExpression';
export const isBlank = (node: Nodes) => node.type === 'text' && !node.value.trim();

const COMMENT = /^\s*(\/\*[\s\S]*?\*\/\s*)*$/;
export const isComment = (node: Nodes) => isExpression(node) && COMMENT.test((node as { value: string }).value);

export function childrenOf(node: Nodes): RootContent[] {
  return 'children' in node ? ((node as Parents).children as RootContent[]) : [];
}

/** A paragraph that holds nothing but tags is those tags, without the paragraph. */
function unravel(node: Nodes) {
  if (!('children' in node)) return;
  const parent = node as Parents;
  parent.children = (parent.children as RootContent[]).flatMap((child): RootContent[] => {
    unravel(child);
    if (child.type !== 'paragraph') return [child];
    const { children } = child;
    const tags = children.filter((entry) => isJsx(entry) || isExpression(entry));
    if (!tags.length || !children.every((entry) => isJsx(entry) || isExpression(entry) || isBlank(entry))) return [child];
    return tags.map((entry) => {
      (entry as { type: string }).type = isJsx(entry) ? 'mdxJsxFlowElement' : 'mdxFlowExpression';
      return entry;
    });
  }) as typeof parent.children;
}

export function parseMdx(source: string): Root {
  const tree = fromMarkdown(source, {
    extensions: [gfm(), mdxjs()],
    mdastExtensions: [gfmFromMarkdown(), mdxFromMarkdown()],
  });
  unravel(tree);
  return tree;
}

/** Thrown for code the editor can't work out, such as function calls. */
export class NotStatic extends Error {}

/** The value of an expression made of plain data. */
export function evaluate(node: Expression | Program['body'][number], scope: Record<string, unknown> = {}): unknown {
  switch (node.type) {
    case 'ExpressionStatement':
      return evaluate(node.expression as Expression, scope);
    case 'Literal':
      return node.value;
    case 'ArrayExpression':
      return node.elements.map((element) => evaluate(element as Expression, scope));
    case 'ObjectExpression':
      return Object.fromEntries(
        node.properties.map((property) => {
          if (property.type !== 'Property' || property.computed) throw new NotStatic();
          const key = property.key.type === 'Identifier' ? property.key.name : String((property.key as { value?: unknown }).value);
          return [key, evaluate(property.value as Expression, scope)];
        })
      );
    case 'TemplateLiteral':
      return node.quasis.map((quasi, index) => `${quasi.value.cooked ?? ''}${node.expressions[index] ? String(evaluate(node.expressions[index], scope)) : ''}`).join('');
    case 'UnaryExpression': {
      const value = evaluate(node.argument, scope);
      if (node.operator === '-') return -(value as number);
      if (node.operator === '!') return !value;
      break;
    }
    case 'Identifier':
      if (node.name === 'undefined') return undefined;
      if (Object.hasOwn(scope, node.name)) return scope[node.name];
  }
  throw new NotStatic();
}

/** Value of an attribute: text, true for a bare name, or the data in its braces. */
export function attributeValue(attribute: JsxElement['attributes'][number], scope?: Record<string, unknown>): unknown {
  if (attribute.type !== 'mdxJsxAttribute') throw new NotStatic();
  const { value } = attribute;
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value;
  const statement = value.data?.estree?.body[0];
  if (!statement) throw new NotStatic();
  return evaluate(statement as Program['body'][number], scope);
}
