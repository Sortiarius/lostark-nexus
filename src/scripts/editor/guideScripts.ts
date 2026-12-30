/**
 * The `<script>`s of the guide components, for the editor's preview. On the site they run once when the
 * page loads; here they run for each part of the page that was drawn again, and see only that part.
 */
type ComponentScript = (document: Document) => void;

const scripts = new Map<string, ComponentScript>();
const started = new Set<string>();
let ids = 0;

/** Called by the modules `guide-components-plugin.mjs` generates. */
export function registerScript(id: string, script: ComponentScript): void {
  scripts.set(id, script);
}

/** Stands in for Math.random() and crypto.randomUUID() in components, so ids stay the same between redraws. */
export function stableId(): number {
  ids += 1;
  return 0.1 + ids / 1e6;
}

export function resetIds(): void {
  ids = 0;
}

/** The document as a component's script should see it: queries find only what is inside `roots`. */
function scoped(roots: Element[], first: boolean): Document {
  const find = (selector: string) =>
    roots.flatMap((root) => [...(root.matches(selector) ? [root] : []), ...root.querySelectorAll(selector)]);
  return new Proxy(document, {
    get(target, key) {
      if (key === 'querySelectorAll') return find;
      if (key === 'querySelector') return (selector: string) => find(selector)[0] ?? target.querySelector(selector);
      // Listeners on the document already cover new elements.
      if (key === 'addEventListener' && !first) return () => {};
      const value = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

export function runScripts(ids: Iterable<string>, roots: Element[]): void {
  if (!roots.length) return;
  for (const id of ids) {
    const script = scripts.get(id);
    if (!script) continue;
    const first = !started.has(id);
    started.add(id);
    try {
      script(scoped(roots, first));
    } catch (error) {
      console.error(`[editor] the script of ${id.replace(/^.*\//, '').replace(/\?.*$/, '')} failed`, error);
    }
  }
}
