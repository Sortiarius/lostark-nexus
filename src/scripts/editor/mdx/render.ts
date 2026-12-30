/** Draws MDX with the site's own components. Has to give the same HTML as the site's build. */
import { createComponent, render as template, renderComponent, unescapeHTML as raw } from '@astrojs/runtime/server';
import { createRenderer } from '@astrojs/runtime/render';
import type { Nodes, PhrasingContent, RootContent } from 'mdast';
import * as components from 'virtual:guide-components';
import { BUILD_SCOPE_SEPARATOR } from '../../../lib/builds';
import { skillIcon } from '../../../lib/skills';
import { resetIds } from '../guideScripts';
import { smartPunctuation } from './punctuation';
import { attributeValue, childrenOf, evaluate, isBlank, isComment, isExpression, isJsx, parseMdx, type JsxElement } from './parse';

type Component = Parameters<typeof renderComponent>[2];
/** Anything Astro accepts between two tags. */
type Html = unknown;

export interface RenderInput {
  /** The MDX without its frontmatter. */
  source: string;
  /** File name without extension; starts the ids of sections. */
  fileId: string;
  /** URL of an image by its path as written in the file. */
  image: (path: string) => string;
}

export interface RenderOutput {
  html: string;
  /** Ids of the component scripts the page needs. */
  scripts: Set<string>;
}

interface Context extends RenderInput {
  result: Parameters<typeof renderComponent>[0];
  scope: Record<string, unknown>;
  /** Number of <Sub>s around the node; undefined outside a <Section>. */
  subs?: number;
}

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const VOID = new Set(['br', 'hr', 'img', 'input', 'wbr', 'source', 'col']);
const registry = components as unknown as Record<string, Component>;

/** Where a block starts in the source, for scrolling to the block being edited. */
export const MARK = 'at:';

const wrap = (tag: string, attributes: string, content: Html): Html => [raw(`<${tag}${attributes}>`), content, raw(`</${tag}>`)];

function problem(name: string, error: unknown): Html {
  const reason = error instanceof Error && error.message ? error.message : 'it uses code the preview can’t run';
  return raw(`<div class="preview-problem"><b>${escape(name)}</b> can’t be shown: ${escape(reason)}</div>`);
}

function slug(text: string): string {
  return text.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
}
const plain = (node: Nodes): string => ('value' in node ? node.value : childrenOf(node).map(plain).join(''));

function image(context: Context, src: string, alt: string): Html {
  return renderComponent(context.result, 'img', registry.img, { src: context.image(src), alt }, {}) as Html;
}

function element(node: JsxElement, context: Context): Html {
  const { name } = node;
  if (!name) return blocks(childrenOf(node), context);

  const props: Record<string, unknown> = {};
  let subs = context.subs;
  try {
    for (const attribute of node.attributes) {
      if (attribute.type === 'mdxJsxAttribute') props[attribute.name] = attributeValue(attribute, context.scope);
    }
    if (name === 'Section') subs = 0;
    if (name === 'Sub') {
      if (subs === undefined) throw new Error('a subheading has to be inside a section');
      if (subs > 3) throw new Error('subheadings are nested too deeply');
      props.level = String(3 + subs);
      subs += 1;
    }
    if ((name === 'Section' || name === 'Sub') && typeof props.id === 'string') {
      props.id = `${context.fileId}${BUILD_SCOPE_SEPARATOR}${props.id}`;
    }
    for (const key of ['src', 'heroImage']) if (typeof props[key] === 'string') props[key] = context.image(props[key]);
  } catch (error) {
    return problem(`<${name}>`, error);
  }

  const inner = { ...context, subs };
  const children = childrenOf(node).filter((child) => !isComment(child));

  if (/^[a-z]/.test(name)) {
    delete props.slot;
    const attributes = Object.entries(props)
      .filter(([, value]) => value !== false && value !== undefined && value !== null)
      .map(([key, value]) => ` ${key === 'className' ? 'class' : key}${value === true ? '' : `="${escape(style(value))}"`}`)
      .join('');
    if (VOID.has(name)) return raw(`<${name}${attributes}>`);
    return wrap(name, attributes, blocks(children, inner));
  }

  const component = registry[name];
  if (!component || name === 'img') return problem(`<${name}>`, new Error('there is no such component'));

  const slots: Record<string, RootContent[]> = {};
  for (const child of children) {
    const target = isJsx(child) ? child.attributes.find((entry) => entry.type === 'mdxJsxAttribute' && entry.name === 'slot') : undefined;
    const slot = typeof target?.value === 'string' ? target.value : 'default';
    (slots[slot] ??= []).push(child);
  }
  if (slots.default?.every(isBlank)) delete slots.default;

  // Rendered on its own, so that one wrong value doesn't take the whole preview down.
  const attempt = async (): Promise<unknown> => {
    try {
      const instance = await renderComponent(
        context.result,
        name,
        component,
        props,
        Object.fromEntries(
          Object.entries(slots).map(([slot, nodes]) => [slot, () => (name === 'Section' || name === 'Sub' ? marked(nodes, inner) : blocks(nodes, inner))])
        ) as never
      );
      const chunks: unknown[] = [];
      await (instance as { render: (destination: { write: (chunk: unknown) => void }) => unknown }).render({
        write: (chunk) => chunks.push(chunk),
      });
      return { render: (destination: { write: (chunk: unknown) => void }) => chunks.forEach((chunk) => destination.write(chunk)) };
    } catch (error) {
      return problem(`<${name}>`, error);
    }
  };
  return attempt();
}

function style(value: unknown): string {
  if (typeof value !== 'object' || !value) return String(value);
  return Object.entries(value)
    .map(([key, entry]) => `${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}:${entry}`)
    .join(';');
}

function inline(nodes: PhrasingContent[] | RootContent[], context: Context): Html {
  return nodes.map((node) => one(node, context));
}

function blocks(nodes: RootContent[], context: Context): Html {
  return nodes.map((node) => one(node, context));
}

function marked(nodes: RootContent[], context: Context): Html {
  return nodes.map((node) => [raw(`<!--${MARK}${node.position?.start.offset ?? 0}-->`), one(node, context)]);
}

function one(node: RootContent, context: Context): Html {
  if (isJsx(node)) return element(node, context);
  if (isExpression(node)) {
    if (isComment(node)) return '';
    try {
      const { data } = node as { data?: { estree?: { body: Parameters<typeof evaluate>[0][] } } };
      const value = evaluate(data!.estree!.body[0], context.scope);
      return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
    } catch (error) {
      return problem('Code', error);
    }
  }
  switch (node.type) {
    case 'text':
      return node.value;
    case 'paragraph':
      return wrap('p', '', inline(node.children, context));
    case 'heading':
      return wrap(`h${node.depth}`, ` id="${escape(slug(plain(node)))}"`, inline(node.children, context));
    case 'strong':
      return wrap('strong', '', inline(node.children, context));
    case 'emphasis':
      return wrap('em', '', inline(node.children, context));
    case 'delete':
      return wrap('del', '', inline(node.children, context));
    case 'inlineCode':
      return raw(`<code>${escape(node.value)}</code>`);
    case 'break':
      return raw('<br>');
    case 'link':
      return wrap('a', ` href="${escape(node.url)}"${node.title ? ` title="${escape(node.title)}"` : ''}`, inline(node.children, context));
    case 'image':
      return image(context, node.url, node.alt ?? '');
    case 'thematicBreak':
      return raw('<hr>');
    case 'blockquote':
      return wrap('blockquote', '', blocks(node.children, context));
    case 'code':
      return raw(
        `<pre class="astro-code github-dark" style="background-color:#24292e;color:#e1e4e8; overflow-x: auto;" tabindex="0" data-language="${escape(node.lang ?? 'plaintext')}"><code>${node.value
          .split('\n')
          .map((line) => `<span class="line">${escape(line)}</span>`)
          .join('\n')}</code></pre>`
      );
    case 'list': {
      const loose = node.spread || node.children.some((item) => item.spread);
      const items = node.children.map((item) =>
        wrap(
          'li',
          '',
          item.children.map((child) => (!loose && child.type === 'paragraph' ? inline(child.children, context) : one(child, context)))
        )
      );
      const start = node.ordered && node.start !== null && node.start !== undefined && node.start !== 1 ? ` start="${node.start}"` : '';
      return wrap(node.ordered ? 'ol' : 'ul', start, items);
    }
    case 'table': {
      const rows = node.children.map((row, index) =>
        wrap(
          'tr',
          '',
          row.children.map((cell, column) => {
            const align = node.align?.[column];
            return wrap(index ? 'td' : 'th', align ? ` style="text-align:${align}"` : '', inline(cell.children, context));
          })
        )
      );
      return wrap('table', '', [wrap('thead', '', rows[0]), rows.length > 1 && wrap('tbody', '', rows.slice(1))]);
    }
    default:
      return '';
  }
}

const { renderToString } = createRenderer({ site: 'https://localhost' });

export async function renderMdx(input: RenderInput): Promise<RenderOutput> {
  const tree = parseMdx(input.source);
  smartPunctuation(tree, input.source);
  const scripts = new Set<string>();
  resetIds();

  const scope: Record<string, unknown> = {};
  for (const node of tree.children) {
    if (node.type !== 'mdxjsEsm') continue;
    for (const [, name, path] of node.value.matchAll(/import\s+(\w+)\s+from\s+['"]([^'"]+)['"]/g)) scope[name] = input.image(path);
  }

  const Page = createComponent((result: Context['result']) => {
    // Scripts are run by the preview after each drawing, not by the page.
    result.inlinedScripts = { get: (id: string) => (scripts.add(id), '') } as never;
    return template`${marked(tree.children, { ...input, result, scope })}`;
  });
  const html = await renderToString(Page as never, { partial: true });
  return { html, scripts };
}

/** Artwork and build button of a guide page. */
export async function renderGuideHeader(hero: Record<string, unknown>, build: Record<string, unknown> & { icon: string }): Promise<string> {
  const Page = createComponent((result: Context['result']) => {
    result.inlinedScripts = { get: () => '' } as never;
    const builds = [{ ...build, icon: build.icon ? skillIcon(build.icon) : undefined }];
    return template`${renderComponent(result, 'Hero', registry.Hero, hero, {})}<div class="build-picker">${renderComponent(result, 'BuildBadges', registry.BuildBadges, { builds, defaultId: build.id, activeId: build.id }, {})}</div>`;
  });
  return renderToString(Page as never, { partial: true });
}
