import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Satteri mdast plugin for build and article files:
 *  - prefixes every <Section id="…"> and <Sub id="…"> with the file's id, so several
 *    builds of one spec (or articles) can share a page without duplicate anchors;
 *  - sets the heading `level` of every <Sub> from how deeply it is nested: 3 directly
 *    under a <Section>, 4 under that, and so on up to 6;
 *  - records each section and sub-section (unprefixed id, title, level, and the
 *    `icon` prop when given) in the frontmatter as `sections`, which the spec and article pages use to build the
 *    table of contents.
 * Must stay in sync with BUILD_SCOPE_SEPARATOR in `src/lib/builds.ts`.
 */
const SEPARATOR = '--';
const SUB = 'Sub';
const MAX_LEVEL = 6;

function subLevel(node, context, id) {
  let subAncestors = 0;
  for (let parent = context.parent(node); parent; parent = context.parent(parent)) {
    if (parent.name === 'Section') {
      const level = 3 + subAncestors;
      if (level > MAX_LEVEL) {
        throw new Error(`<Sub id="${id}"> is nested too deeply; the deepest heading level is h${MAX_LEVEL}`);
      }
      return level;
    }
    if (parent.name === SUB) subAncestors++;
  }
  throw new Error(`<Sub id="${id}"> must be inside a <Section>`);
}

export default function buildIdsPlugin(ctx) {
  if (!ctx.fileURL) return null;
  const filePath = fileURLToPath(ctx.fileURL).replace(/\\/g, '/');
  if (!filePath.includes('/content/builds/') && !filePath.includes('/content/articles/')) return null;

  const buildId = path.posix.basename(filePath, path.posix.extname(filePath));

  const scopeSection = (node, context) => {
    if (node.name !== 'Section' && node.name !== SUB) return;
    const id = node.attributes.find((attr) => attr.type === 'mdxJsxAttribute' && attr.name === 'id');
    if (typeof id?.value !== 'string') {
      if (node.name === SUB) throw new Error(`<Sub> without a string id in "${buildId}"`);
      return;
    }
    const title = node.attributes.find((attr) => attr.type === 'mdxJsxAttribute' && attr.name === 'title');
    const level = node.name === SUB ? subLevel(node, context, id.value) : 2;
    // icon="Chaos Dungeon" names an icon; icon={false} turns the automatic class icon off.
    const iconAttr = node.attributes.find((attr) => attr.type === 'mdxJsxAttribute' && attr.name === 'icon');
    const icon =
      typeof iconAttr?.value === 'string'
        ? iconAttr.value
        : iconAttr?.value?.value?.trim() === 'false'
          ? false
          : undefined;

    const frontmatter = context.data.astro.frontmatter;
    frontmatter.sections ??= [];
    frontmatter.sections.push({
      id: id.value,
      title: typeof title?.value === 'string' ? title.value : id.value,
      level,
      ...(icon !== undefined && { icon }),
    });

    context.setAttribute(node, 'id', `${buildId}${SEPARATOR}${id.value}`);
    if (node.name === SUB) context.setAttribute(node, 'level', String(level));
  };

  return {
    name: 'build-ids',
    mdxJsxFlowElement: scopeSection,
    mdxJsxTextElement: scopeSection,
  };
}
