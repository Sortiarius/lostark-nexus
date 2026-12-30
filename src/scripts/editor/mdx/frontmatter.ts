/** The settings between the `---` lines of a file. Settings that didn't change keep their exact text. */
import { isMap, isScalar, parse, parseDocument, stringify, type Pair } from 'yaml';
import type { Front } from '../messages';

export interface SplitFile {
  yaml: string;
  body: string;
}

export function splitFile(file: string): SplitFile {
  const text = file.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const match = text.match(/^---\n([\s\S]*?)\n?---[ \t]*(?:\n|$)/);
  return match ? { yaml: match[1], body: text.slice(match[0].length) } : { yaml: '', body: text };
}

export const joinFile = ({ yaml, body }: SplitFile): string => `---\n${yaml.replace(/\n$/, '')}\n---\n${body}`;

export function readFront(yaml: string): Front {
  const value: unknown = parse(yaml);
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Front) : {};
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const isUnset = (value: unknown) => value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length);
const write = (key: string, value: unknown) => stringify({ [key]: value }, { lineWidth: 0 }).trimEnd();

export function writeFront(front: Front, original = ''): string {
  const before = readFront(original);
  const document = parseDocument(original);
  let yaml = original;
  const pairs = isMap(document.contents) ? (document.contents.items as Pair[]) : [];
  // From the end, so the places of earlier settings stay right.
  for (const pair of [...pairs].reverse()) {
    const key = isScalar(pair.key) ? String(pair.key.value) : '';
    if (!key || same(before[key], front[key])) continue;
    const start = (pair.key as { range: [number, number, number] }).range[0];
    const valueRange = (pair.value as { range?: [number, number, number] } | null)?.range;
    let end = valueRange?.[1] ?? yaml.indexOf(':', start) + 1;
    if (isUnset(front[key])) {
      const newline = yaml.indexOf('\n', end);
      yaml = yaml.slice(0, start) + (newline < 0 ? '' : yaml.slice(newline + 1));
    } else {
      while (yaml[end - 1] === '\n') end--;
      yaml = yaml.slice(0, start) + write(key, front[key]) + yaml.slice(end);
    }
  }
  const added = Object.entries(front).filter(([key, value]) => !(key in before) && !isUnset(value));
  return [yaml.replace(/\n$/, ''), ...added.map(([key, value]) => write(key, value))].filter(Boolean).join('\n');
}
