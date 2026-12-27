/**
 * Compact form of game text, for hand translations (see scripts/data/kr-text.en.json).
 *
 * In the compact form:
 *   - every top-level <$…/> token (macros, table lookups, calculations) becomes §1, §2, …
 *     in order of appearance, so a translation keeps the source's live numbers;
 *   - <FONT COLOR='#rrggbb'>…</FONT> becomes [rrggbb]…[/].
 *
 * compact(source) gives { text, tokens }; expand(translation, tokens) puts the source's
 * tokens and font tags back into a translation, giving text the renderer can read.
 */

/** "<$A <$B/> />x" → { text: "§1x", tokens: ["<$A <$B/> />"] } */
export function compact(source) {
  const tokens = [];
  let text = '';
  let i = 0;
  while (i < source.length) {
    if (source.startsWith('<$', i)) {
      let depth = 0;
      let j = i;
      while (j < source.length) {
        if (source.startsWith('<$', j)) {
          depth++;
          j += 2;
        } else if (source.startsWith('/>', j)) {
          depth--;
          j += 2;
          if (depth === 0) break;
        } else {
          j++;
        }
      }
      tokens.push(source.slice(i, j));
      text += `§${tokens.length}`;
      i = j;
    } else {
      text += source[i++];
    }
  }
  text = text.replace(/<FONT COLOR='#([0-9a-fA-F]{6})'>/g, '[$1]').replace(/<\/FONT>/gi, '[/]');
  return { text, tokens };
}

/** Inverse of compact: §n → the source's nth token, [rrggbb]…[/] → FONT tags. */
export function expand(text, tokens) {
  return text
    .replace(/§(\d+)/g, (_, n) => {
      const token = tokens[n - 1];
      if (token === undefined) throw new Error(`no token §${n}`);
      return token;
    })
    .replace(/\[([0-9a-fA-F]{6})\]/g, "<FONT COLOR='#$1'>")
    .replace(/\[\/\]/g, '</FONT>');
}
