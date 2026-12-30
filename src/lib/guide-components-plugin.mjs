/**
 * Lets the editor's preview (`/editor/preview/`) render the real guide components in the browser.
 *
 * Astro only compiles `.astro` files for the server and gives the browser an empty module. For
 * `virtual:guide-components`, this plugin compiles them for the browser as well: `X.astro` becomes
 * `X.astro-guide.js`, and each of its `<script>`s `X.astro-guide-<n>.js`, a function that can run again
 * after the preview redraws. Styles come from the page, which imports the same components.
 * Modules that need the server or all of the game data are replaced by src/scripts/editor/shims/.
 */
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transformWithOxc } from 'vite';

const VIRTUAL = 'virtual:guide-components';
const COMPONENT = /\.astro-guide\.js$/;
const SCRIPT = /\.astro-guide-(\d+)\.js$/;

const src = fileURLToPath(new URL('../', import.meta.url)).replace(/\\/g, '/');
const shim = (name) => `${src}scripts/editor/shims/${name}.ts`;
const SHIMS = {
  'astro:content': shim('content'),
  'astro:assets': shim('assets'),
  'node:fs': shim('node'),
  'node:path': shim('node'),
};

/** Rewritten in the source, because Astro's own plugins resolve `astro:` imports first. */
const useShims = (code) =>
  code.replace(/(\bfrom\s*|\bimport\s*)(['"])([^'"]+)\2/g, (statement, start, quote, source) => {
    const replacement = SHIMS[source] ?? (/\/items$/.test(source) ? shim('items') : undefined);
    return replacement ? `${start}${quote}${replacement}${quote}` : statement;
  });

const clean = (id) => id.replace(/[?#].*$/, '').replace(/\\/g, '/');

/** Astro's own compiler, found through Astro so the versions always match. */
async function loadCompiler() {
  const astro = createRequire(import.meta.url).resolve('astro/package.json');
  const plugin = createRequire(astro).resolve('@astrojs/vite-plugin-astro');
  return import(pathToFileURL(createRequire(plugin).resolve('@astrojs/compiler-rs')).href);
}

export default function guideComponents() {
  let root = '';
  let compiler;

  async function compile(file) {
    compiler ??= await loadCompiler();
    const result = compiler.transform(await readFile(file, 'utf8'), {
      filename: file,
      // Same name as Astro uses, so the scoped styles match.
      normalizedFilename: file.startsWith(root) ? file.slice(root.length - 1) : file,
      internalURL: '@astrojs/runtime/compiler-runtime',
      scopedStyleStrategy: 'attribute',
      resultScopedSlot: true,
      compact: 'jsx',
      sourcemap: 'external',
      resolvePath: (specifier) => specifier,
    });
    const error = result.diagnostics.find((entry) => entry.severity === 'error');
    if (error) throw new Error(`${file}: ${error.text}`);
    return result;
  }

  const typescript = async (code, file) => ({ code: (await transformWithOxc(code, `${file}.ts`)).code, map: null });

  return {
    name: 'guide-components',
    enforce: 'pre',
    applyToEnvironment: (environment) => environment.config.consumer === 'client',

    // Found only through generated modules, so Vite would otherwise prepare them late and reload the page.
    config: () => ({
      optimizeDeps: {
        include: [
          '@astrojs/runtime/compiler-runtime',
          '@astrojs/runtime/render',
          '@astrojs/runtime/server',
          'mdast-util-from-markdown',
          'mdast-util-gfm',
          'mdast-util-mdx',
          'micromark-extension-gfm',
          'micromark-extension-mdxjs',
        ],
      },
    }),

    configResolved(config) {
      root = `${config.root.replace(/\\/g, '/').replace(/\/$/, '')}/`;
    },

    async resolveId(source, importer, options) {
      if (source === VIRTUAL) return `\0${VIRTUAL}`;
      const wanted = clean(source);
      if (COMPONENT.test(wanted) || SCRIPT.test(wanted)) {
        if (wanted.startsWith(root)) return wanted;
        if (wanted.startsWith('/src/')) return root + wanted.slice(1);
        return importer ? path.posix.join(path.posix.dirname(clean(importer)), wanted) : undefined;
      }
      if (!importer) return;
      const from = clean(importer);
      const fromComponent = importer === `\0${VIRTUAL}` || COMPONENT.test(from) || SCRIPT.test(from);
      if (!fromComponent || !source.endsWith('.astro')) return;
      const resolved = await this.resolve(source, from, { ...options, skipSelf: true });
      return resolved && `${clean(resolved.id)}-guide.js`;
    },

    async load(id) {
      if (id === `\0${VIRTUAL}`) {
        const index = await readFile(`${src}components/guide/index.ts`, 'utf8');
        this.addWatchFile(`${src}components/guide/index.ts`);
        // The artwork of a guide page is no guide component, but the preview draws it too.
        return `${index}\nexport { default as Hero } from './Hero.astro';\n`.replace(/(['"])\.\//g, `$1${src}components/guide/`);
      }
      const file = clean(id);
      if (COMPONENT.test(file)) {
        const component = file.replace(/-guide\.js$/, '');
        this.addWatchFile(component);
        const { code, scripts } = await compile(component);
        const name = path.posix.basename(component);
        const registered = scripts.map(
          (_, index) =>
            `import $$script${index} from "./${name}-guide-${index}.js";\n` +
            `$$registerScript(${JSON.stringify(`${component}?astro&type=script&index=${index}&lang.ts`)}, $$script${index});`
        );
        return typescript(
          [
            `import { registerScript as $$registerScript, stableId as $$stableId } from "${src}scripts/editor/guideScripts.ts";`,
            // Styles are on the page already.
            useShims(code)
              .replace(/^import\s+"[^"]*[?&]astro&type=style[^"]*";?$/gm, '')
              // Ids that change on every redraw would make each one look edited.
              .replaceAll('Math.random()', '$$$$stableId()')
              .replaceAll('crypto.randomUUID()', '$$$$stableId()'),
            ...registered,
          ].join('\n'),
          component
        );
      }
      const script = file.match(SCRIPT);
      if (script) {
        const component = file.replace(SCRIPT, '.astro');
        this.addWatchFile(component);
        const { scripts } = await compile(component);
        const entry = scripts[Number(script[1])];
        const imports = [];
        const body = (entry.code ?? '').replace(/^\s*import\s[^;]*?['"][^'"]+['"];?\s*$/gm, (line) => (imports.push(line), ''));
        return typescript(`${imports.join('\n')}\nexport default function (document: Document) {\n${body}\n}`, component);
      }
    },

    transform(code, id) {
      const file = clean(id);
      if (!file.startsWith(`${src}lib/`) || !file.endsWith('.ts')) return;
      const replaced = useShims(code).replaceAll('process.cwd()', '""');
      if (replaced !== code) return { code: replaced, map: null };
    },
  };
}
