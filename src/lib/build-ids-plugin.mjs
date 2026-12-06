import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Satteri mdast plugin for build and article files:
 *  - prefixes every <Section id="…"> with the file's id, so several builds of one
 *    spec (or articles) can share a page without duplicate anchors;
 *  - records each section (unprefixed id + title) in the frontmatter as
 *    `sections`, which the spec and article pages use to build the table of contents.
 * Must stay in sync with BUILD_SCOPE_SEPARATOR in `src/lib/builds.ts`.
 */
const SEPARATOR = '--';

export default function buildIdsPlugin(ctx) {
  if (!ctx.fileURL) return null;
  const filePath = fileURLToPath(ctx.fileURL).replace(/\\/g, '/');
  if (!filePath.includes('/content/builds/') && !filePath.includes('/content/articles/')) return null;

  const buildId = path.posix.basename(filePath, path.posix.extname(filePath));

  const scopeSection = (node, context) => {
    if (node.name !== 'Section') return;
    const id = node.attributes.find((attr) => attr.type === 'mdxJsxAttribute' && attr.name === 'id');
    if (typeof id?.value !== 'string') return;
    const title = node.attributes.find((attr) => attr.type === 'mdxJsxAttribute' && attr.name === 'title');

    const frontmatter = context.data.astro.frontmatter;
    frontmatter.sections ??= [];
    frontmatter.sections.push({
      id: id.value,
      title: typeof title?.value === 'string' ? title.value : id.value,
    });

    context.setAttribute(node, 'id', `${buildId}${SEPARATOR}${id.value}`);
  };

  return {
    name: 'build-ids',
    mdxJsxFlowElement: scopeSection,
    mdxJsxTextElement: scopeSection,
  };
}
