import { resolveArkPassive } from './arkpassive';
import { img } from './skills';

/**
 * Icon URL of a spec's Ark Passive node, named in the spec YAML as `arkPassive`
 * (e.g. "Order of the Emperor"). The class name pins the node when several
 * classes share a name. Uses the local image when there is one, the AGS CDN
 * otherwise, the same way `<ArkPassive>` does.
 */
export function arkPassiveIconSrc(name?: string, className?: string): string | undefined {
  if (!name) return undefined;
  const ref = resolveArkPassive({ label: name, class: className });
  if (ref.warning) console.warn(`[specIcon] ${ref.warning}`);
  const node = ref.node;
  if (!node) return undefined;
  return node.image ? img(node.image) : node.cdn;
}
