/** Curly quotes, dashes and ellipses, as the site's Markdown processor writes them. Changes the tree in place. */
import type { Nodes, Text } from 'mdast';
import { childrenOf } from './parse';

const SPACE = /^\s?$/;
const PUNCTUATION = /[\p{P}\p{S}]/u;

function educate(root: Nodes, source: string) {
  const texts: Text[] = [];
  const collect = (node: Nodes) => (node.type === 'text' ? texts.push(node) : childrenOf(node).forEach(collect));
  collect(root);

  /** An opening ' that has no partner yet; it stays an apostrophe unless one follows. */
  let single: { text: string[]; index: number } | undefined;
  let double = false;
  const finished: [Text, string[]][] = [];

  for (const node of texts) {
    const text = [...node.value];
    const start = node.position?.start.offset ?? 0;
    const end = node.position?.end.offset ?? 0;
    for (let index = 0; index < text.length; index++) {
      const char = text[index];
      if (char !== "'" && char !== '"') continue;
      // After a tag it is an apostrophe: <Skill … />'s.
      const before = text[index - 1] ?? (source[start - 1] === '>' ? 'a' : (source[start - 1] ?? ''));
      const after = text[index + 1] ?? source[end] ?? '';
      const canOpen = !SPACE.test(after) && (!PUNCTUATION.test(after) || SPACE.test(before) || PUNCTUATION.test(before));
      const canClose = !SPACE.test(before) && (!PUNCTUATION.test(before) || SPACE.test(after) || PUNCTUATION.test(after));
      const opens = canOpen && (char === '"' || !canClose || PUNCTUATION.test(before));
      if (char === "'") {
        text[index] = '’';
        if (single && canClose) {
          single.text[single.index] = '‘';
          single = undefined;
        } else if (opens) single = { text, index };
      } else if (double && canClose) {
        text[index] = '”';
        double = false;
      } else if (opens) {
        text[index] = '“';
        double = true;
      } else text[index] = '”';
    }
    finished.push([node, text]);
  }
  for (const [node, text] of finished) {
    node.value = text
      .join('')
      .replace(/-{2,}/g, (run) => (run.length === 3 ? '—' : run.length === 2 ? '–' : run))
      .replace(/\.{3}/g, '…');
  }
}

const INLINE = new Set(['paragraph', 'heading', 'tableCell']);

export function smartPunctuation(node: Nodes, source: string): void {
  const children = childrenOf(node);
  if (INLINE.has(node.type) || children.some((child) => child.type === 'text')) educate(node, source);
  else for (const child of children) smartPunctuation(child, source);
}
