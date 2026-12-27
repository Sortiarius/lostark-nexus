/**
 * Splits game-text HTML (colored spans, <br>) into plain HTML and skill references, so
 * skill names in a description can be rendered as `<Skill>` chips with tooltips.
 *
 * A name that is the whole content of a color span (the game often highlights skill names
 * that way) replaces the span. A name inside a longer colored phrase splits it: the span is
 * closed before the chip and reopened after, so the phrase keeps its color. Longer names
 * win over names they contain.
 */

export type LinkedSegment = { type: 'html'; html: string } | { type: 'skill'; name: string };

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function linkSkillNames(html: string, names: string[], exclude: string[] = []): LinkedSegment[] {
  const wanted = names.filter((name) => name && !exclude.includes(name)).sort((a, b) => b.length - a.length);
  if (!wanted.length || !html) return [{ type: 'html', html }];

  const alternatives = wanted.map(escape).join('|');
  const bare = new RegExp(`(?<![A-Za-z])(${alternatives})(?![A-Za-z])`, 'g');
  const wrapped = new RegExp(`<span style="color:#[0-9a-fA-F]{3,8}">(${alternatives})</span>`, 'g');

  // \u0000<n>\u0000 marks the nth found name
  const found: string[] = [];
  const mark = (name: string) => `\u0000${found.push(name) - 1}\u0000`;

  let out = html.replace(wrapped, (_, name: string) => mark(name));

  // bare names; inside spans, close and reopen them around the chip
  const open: string[] = [];
  out = out
    .split(/(<[^>]+>)/)
    .map((part) => {
      if (part.startsWith('<')) {
        if (/^<span\b/i.test(part)) open.push(part);
        else if (/^<\/span>/i.test(part)) open.pop();
        return part;
      }
      const close = '</span>'.repeat(open.length);
      const reopen = open.join('');
      return part.replace(bare, (name) => `${close}${mark(name)}${reopen}`);
    })
    .join('')
    // a split at the very start or end of a span leaves it empty
    .replace(/<span style="color:#[0-9a-fA-F]{3,8}"><\/span>/g, '');

  const segments: LinkedSegment[] = [];
  out.split(/\u0000(\d+)\u0000/).forEach((part, i) => {
    if (i % 2) segments.push({ type: 'skill', name: found[Number(part)] });
    else if (part) segments.push({ type: 'html', html: part });
  });
  return segments;
}
