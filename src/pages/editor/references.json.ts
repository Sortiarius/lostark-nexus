/** Everything the editor can mention, except items (see `items.json.ts`). */
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import data from '../../data/map-icons.json';
import { ICON_CDN, mentionTag, type EditorRef } from '../../lib/editorRefs';
import { arkGridCores, coreTip, resolveArkGridCore } from '../../lib/arkgrid';
import { arkPassiveClasses, arkPassiveNodes, resolveArkPassive } from '../../lib/arkpassive';
import { engravings, engravingTip, resolveEngraving } from '../../lib/engravings';
import { getPublishedArticles } from '../../lib/published';
import { plainText } from '../../lib/richText';
import { allSkills, img, resolveSkill, skillClasses } from '../../lib/skills';
import { findTripod, tripodSkills } from '../../lib/tripods';

export const GET: APIRoute = async () => {
  const refs: EditorRef[] = [];

  for (const cls of await getCollection('classes')) {
    refs.push({
      kind: 'class',
      name: cls.data.title,
      tag: mentionTag('Class', { name: cls.data.title }),
      detail: 'Class',
      icon: cls.data.icon ? img(cls.data.icon) : '',
    });
  }
  // A name several entries share only stands for one of them; the others need their id.
  const skillRef = (id: string, name: string) => (resolveSkill(name).id === id ? name : `${name}#${id}`);
  for (const [id, skill] of Object.entries(allSkills)) {
    if (!skill.name) continue;
    refs.push({
      kind: 'skill',
      name: skill.name,
      tag: mentionTag('Skill', { name: skillRef(id, skill.name) }),
      detail: `${skillClasses[skill.class] ?? 'Common'} skill`,
      icon: skill.cdn,
    });
  }
  for (const [id, engraving] of Object.entries(engravings)) {
    refs.push({
      kind: 'engraving',
      name: engraving.name,
      tag: mentionTag('Engraving', { name: engraving.name, id: resolveEngraving({ label: engraving.name }).id === id ? undefined : id }),
      detail: 'Engraving',
      icon: engravingTip(engraving).image,
    });
  }
  for (const [id, core] of Object.entries(arkGridCores)) {
    const tip = coreTip(core, id);
    refs.push({
      kind: 'core',
      name: core.name,
      tag: mentionTag('Core', { name: core.name, id: resolveArkGridCore({ label: core.name }).id === id ? undefined : id }),
      detail: [`${core.category} core`, tip.spec].filter(Boolean).join(', '),
      icon: tip.image,
    });
  }
  for (const [id, node] of Object.entries(arkPassiveNodes)) {
    refs.push({
      kind: 'passive',
      name: node.name,
      tag: mentionTag('ArkPassive', { name: node.name, id: resolveArkPassive({ label: node.name }).id === id ? undefined : id }),
      detail: [node.class ? arkPassiveClasses[node.class] : '', 'Ark Passive'].filter(Boolean).join(' '),
      icon: node.image ? img(node.image) : node.cdn,
    });
  }
  for (const [id, skill] of Object.entries(tripodSkills)) {
    const owner = allSkills[id];
    if (!owner?.name) continue;
    for (const [tier, options] of Object.entries(skill.tiers)) {
      options.forEach((tripod, index) => {
        const byName = findTripod(skill, { name: tripod.name }).tripod === tripod;
        refs.push({
          kind: 'tripod',
          name: tripod.name,
          tag: mentionTag('Tripod', {
            skill: skillRef(id, owner.name),
            ...(byName ? { name: tripod.name } : { tier: Number(tier), option: index + 1 }),
          }),
          detail: `Tripod of ${owner.name}`,
          icon: tripod.cdn,
        });
      });
    }
  }
  for (const [name, ids] of Object.entries(data.names as Record<string, string[]>)) {
    refs.push({ kind: 'icon', name, tag: mentionTag('Icon', { name }), detail: 'Map icon', icon: `${ICON_CDN}minimap_symbol_${ids[0]}.png` });
  }
  for (const article of await getPublishedArticles()) {
    refs.push({
      kind: 'article',
      name: article.data.title,
      tag: mentionTag('ArticleLink', { path: article.data.path }),
      detail: plainText(article.data.summary ?? 'Article'),
      icon: article.data.heroImage ? img(article.data.heroImage) : '',
    });
  }

  // Some entries exist many times with nothing to tell them apart: one is kept, if possible without an id.
  const unique = new Map<string, EditorRef>();
  for (const ref of refs) {
    const key = [ref.kind, ref.name, ref.detail, ref.icon].join('|');
    const other = unique.get(key);
    if (!other || ref.tag.length < other.tag.length) unique.set(key, ref);
  }
  return new Response(JSON.stringify([...unique.values()]), { headers: { 'Content-Type': 'application/json' } });
};
