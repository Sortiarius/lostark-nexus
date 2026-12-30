/**
 * Shared hover/focus tooltip used by the Ark Grid core grid (`ArkCores`) and
 * the Ark Passive tree (`ArkItem`).
 *
 * Markup contract
 * ---------------
 * Trigger:   <el data-arktip-id="…" data-arktip-kind="core|passive" tabindex="0">
 * Payload:   <script type="application/json" data-arktip="core|passive">{ id: … }</script>
 *
 * Payloads are emitted at build time next to the components that reference
 * them, so the page ships only the entries it actually uses and nothing is
 * fetched at runtime. Several payloads of the same kind are merged by id —
 * components may therefore repeat entries without duplicating work.
 */

export type ArkTipKind = 'core' | 'passive' | 'engraving' | 'skill' | 'tripod' | 'item' | 'article';

export interface ArkGridCoreTip {
  name: string;
  category: string;
  type: string;
  grade: string;
  /** Spec the core belongs to, e.g. "Punisher"; absent for Chaos cores. */
  spec?: string;
  points: number[];
  effectsHtml: Record<string, string>;
  image: string;
}

export interface ArkPassiveTipRow {
  level: number;
  html: string;
  current?: boolean;
}

export interface ArkPassiveTip {
  name: string;
  tree: 'evolution' | 'enlightenment' | 'leap';
  image: string;
  rows: ArkPassiveTipRow[];
}

export interface ArkEngravingTip {
  name: string;
  image: string;
  effect: string;
}

export interface ArkSkillTip {
  name: string;
  /** Cooldown in seconds (0 when the skill has none). */
  cooldown: number;
  /** Class subtype, shown as "[label]" under the name; absent when the skill has none. */
  subtype?: { label: string; color: string; plain?: boolean };
  /** Weak Point, attack type, counter, stagger and super armor lines; empty when none apply. */
  details: { text: string; tone: 'yellow' | 'orange' }[];
  image: string;
  /** Effect at the requested level; empty when the skill has no text. */
  effect: string;
}

export interface ArkTripodTip {
  name: string;
  /**1 = blue, 2 = green, 3 = yellow (in-game tier colors). */
  tier: number;
  image: string;
  /** Empty when GameMsg has no English text for the tripod. */
  effect: string;
}

export interface ArkItemTip {
  name: string;
  /** Item grade, 0–9; drives the card tint. */
  grade: number;
  /** Rarity label, e.g. "Legendary"; empty for unknown grades. */
  gradeLabel: string;
  /** Name colour for the grade. */
  gradeColor: string;
  image: string;
  /** Description with game colors; empty when the item has none. */
  effect: string;
  /** Astrogem processing attempts at this rarity; absent for other items. */
  attempts?: number;
  /** Required Willpower of the astrogem; absent for other items. */
  willpower?: number;
}

export interface ArkArticleTip {
  title: string;
  /** Plain-text summary; empty when the article has none. */
  summary: string;
  /** Resolved thumbnail URL. */
  image?: string;
}

const HOVER_MS = 120;
const ARTICLE_HOVER_MS = 300;
const SELECTOR = '[data-arktip-id]';

const TREE_LABELS: Record<string, string> = {
  evolution: 'Evolution',
  enlightenment: 'Enlightenment',
  leap: 'Leap',
};

let started = false;
const store: Partial<Record<ArkTipKind, Record<string, unknown>>> = {};

/** Adds tooltips that were not on the page when it loaded (the editor's preview), and starts the tooltip if needed. */
export function addArkTips(kind: ArkTipKind, tips: Record<string, unknown>): void {
  store[kind] = { ...(store[kind] ?? {}), ...tips };
  initArkTooltip();
}

function esc(value: unknown): string {
  return String(value).replace(/[&<>"]/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'
  );
}

function renderCore(core: ArkGridCoreTip): string {
  const rows = core.points
    .map(
      (p) =>
        `<div class="ark-tip-row"><span class="ark-tip-pt">${p}p</span>` +
        `<div class="ark-tip-effect">${core.effectsHtml[String(p)] ?? ''}</div></div>`
    )
    .join('');

  return (
    `<div class="ark-tip-head">` +
    `<img class="ark-tip-icon" src="${esc(core.image)}" alt="" />` +
    `<div><div class="ark-tip-name">${esc(core.name)}</div>` +
    `<div class="ark-tip-cat">${[core.category, core.grade, core.spec].filter(Boolean).map(esc).join(' · ')}</div></div></div>` +
    `<div class="ark-tip-rows">${rows}</div>`
  );
}

function renderPassive(node: ArkPassiveTip): string {
  const rows = node.rows
    .map(
      (row) =>
        `<div class="ark-tip-row${row.current ? ' is-current' : ''}">` +
        `<span class="ark-tip-pt">Lv.${row.level}</span>` +
        `<div class="ark-tip-effect">${row.html}</div></div>`
    )
    .join('');

  return (
    `<div class="ark-tip-head">` +
    `<img class="ark-tip-icon ark-tip-icon--${node.tree}" src="${esc(node.image)}" alt="" />` +
    `<div><div class="ark-tip-name">${esc(node.name)}</div>` +
    `<div class="ark-tip-cat ark-tip-cat--${node.tree}">${TREE_LABELS[node.tree] ?? esc(node.tree)}</div>` +
    `</div></div>` +
    `<div class="ark-tip-rows">${rows}</div>`
  );
}

/** Mokokompendium-style engraving card: icon, name, max-level effect. */
function renderEngraving(engraving: ArkEngravingTip): string {
  return (
    `<div class="ark-tip-head">` +
    `<img class="ark-tip-icon" src="${esc(engraving.image)}" alt="" />` +
    `<div><div class="ark-tip-name">${esc(engraving.name)}</div></div></div>` +
    `<div class="ark-tip-body">${engraving.effect}</div>`
  );
}

/** Mokokompendium-style skill card: icon, name, cooldown, description. */
function renderSkill(skill: ArkSkillTip): string {
  const subtype = skill.subtype
    ? `<div class="ark-tip-subtype" style="color: ${esc(skill.subtype.color)}">${skill.subtype.plain ? esc(skill.subtype.label) : `[${esc(skill.subtype.label)}]`}</div>`
    : '';
  const cooldown = skill.cooldown > 0 ? `<div class="ark-tip-cat">Cooldown ${skill.cooldown}s</div>` : '';
  const meta = subtype + cooldown;
  const effect = skill.effect ? `<div class="ark-tip-body">${skill.effect}</div>` : '';
  const details = (skill.details ?? [])
    .map((d) => `<div class="ark-tip-detail ark-tip-detail--${d.tone}">${esc(d.text)}</div>`)
    .join('');
  const body = effect || details
    ? `${effect}${details ? `<div class="ark-tip-details">${details}</div>` : ''}`
    : `<div class="ark-tip-body ark-tip-empty">No description available</div>`;

  return (
    `<div class="ark-tip-head">` +
    `<img class="ark-tip-icon" src="${esc(skill.image)}" alt="" />` +
    `<div><div class="ark-tip-name">${esc(skill.name)}</div>${meta}</div></div>` +
    body
  );
}

/** Mokokompendium-style tripod card: tier-tinted icon, name, description. */
function renderTripod(tripod: ArkTripodTip): string {
  const body = tripod.effect
    ? `<div class="ark-tip-body">${tripod.effect}</div>`
    : `<div class="ark-tip-body ark-tip-empty">No description available</div>`;

  return (
    `<div class="ark-tip-head">` +
    `<img class="ark-tip-icon ark-tip-icon--tier${tripod.tier}" src="${esc(tripod.image)}" alt="" />` +
    `<div><div class="ark-tip-name">${esc(tripod.name)}</div></div></div>` +
    body
  );
}

/** Item card: grade-tinted name, rarity line, description. */
function renderItem(item: ArkItemTip): string {
  const cat = item.gradeLabel
    ? `<div class="ark-tip-cat ark-tip-cat--grade" style="color: ${esc(item.gradeColor)}">${esc(item.gradeLabel)}</div>`
    : '';
  const body = item.effect
    ? `<div class="ark-tip-body">${item.effect}</div>`
    : `<div class="ark-tip-body ark-tip-empty">No description available</div>`;
  const details = [
    item.attempts !== undefined ? `Processing attempts: ${item.attempts}` : '',
    item.willpower !== undefined ? `Required willpower: ${item.willpower}` : '',
  ]
    .filter(Boolean)
    .map((line) => `<div class="ark-tip-detail ark-tip-detail--plain">${line}</div>`)
    .join('');
  const detailBlock = details ? `<div class="ark-tip-details">${details}</div>` : '';

  return (
    `<div class="ark-tip-head">` +
    `<img class="ark-tip-icon ark-tip-icon--item" src="${esc(item.image)}" alt="" />` +
    `<div><div class="ark-tip-name" style="color: ${esc(item.gradeColor)}">${esc(item.name)}</div>${cat}</div></div>` +
    body +
    detailBlock
  );
}

/** Article preview: optional thumbnail, title and plain-text summary. */
function renderArticle(article: ArkArticleTip): string {
  const thumb = article.image ? `<img class="ark-tip-thumb" src="${esc(article.image)}" alt="" />` : '';
  const body = article.summary
    ? `<div class="ark-tip-body">${esc(article.summary)}</div>`
    : `<div class="ark-tip-body ark-tip-empty">No summary yet</div>`;

  return thumb + `<div class="ark-tip-head"><div><div class="ark-tip-name">${esc(article.title)}</div></div></div>` + body;
}

const RENDERERS: Record<ArkTipKind, (data: never) => string> = {
  core: renderCore as (data: never) => string,
  passive: renderPassive as (data: never) => string,
  engraving: renderEngraving as (data: never) => string,
  skill: renderSkill as (data: never) => string,
  tripod: renderTripod as (data: never) => string,
  item: renderItem as (data: never) => string,
  article: renderArticle as (data: never) => string,
};

/** Idempotent: binds the delegated listeners once, no matter how many
 *  components import this module on the same page. */
export function initArkTooltip(): void {
  if (started || typeof document === 'undefined') return;

  for (const source of document.querySelectorAll<HTMLScriptElement>('script[data-arktip]')) {
    const kind = (source.dataset.arktip || '') as ArkTipKind;
    if (!RENDERERS[kind]) continue;
    try {
      const parsed = JSON.parse(source.textContent || '{}') as Record<string, unknown>;
      store[kind] = { ...(store[kind] ?? {}), ...parsed };
    } catch {
      /* skip malformed payload */
    }
  }
  if (!Object.values(store).some((bucket) => bucket && Object.keys(bucket).length)) return;
  started = true;

  const card = document.createElement('div');
  card.className = 'ark-tip';
  card.setAttribute('role', 'tooltip');
  // A manual popover lives in the top layer, so it stays above an open <dialog>
  // (showModal), which z-index alone cannot do. Shown/hidden via showPopover().
  card.setAttribute('popover', 'manual');
  document.body.appendChild(card);

  let timer: ReturnType<typeof setTimeout> | undefined;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  // invalidates fade-in callbacks that were queued before a hide()
  let seq = 0;

  function show(trigger: HTMLElement): void {
    // a fresh show cancels a pending hide, otherwise a quick pointer-out →
    // pointer-in would let the delayed `hidden = true` land after this call
    clearTimeout(hideTimer);
    const kind = (trigger.dataset.arktipKind || 'core') as ArkTipKind;
    const id = trigger.dataset.arktipId || '';
    const data = store[kind]?.[id];
    const render = RENDERERS[kind];
    if (!data || !render) return;

    // variant tint: passives by tree, tripods by tier (1 blue, 2 green, 3 yellow)
    let variant = '';
    if (kind === 'passive') {
      const tree = (data as ArkPassiveTip).tree;
      if (tree) variant = ` ark-tip--${tree}`;
    } else if (kind === 'tripod') {
      const tier = (data as ArkTripodTip).tier;
      if (tier) variant = ` ark-tip--tripod-${tier}`;
    } else if (kind === 'item') {
      variant = ` ark-tip--grade-${(data as ArkItemTip).grade}`;
    }
    card.className = 'ark-tip ark-tip--' + kind + variant;
    card.innerHTML = render(data as never);

    if (!card.matches(':popover-open')) card.showPopover();
    const rect = trigger.getBoundingClientRect();
    const gap = 10;
    const margin = 12;
    card.style.left = '0px';
    card.style.top = '0px';
    const tip = card.getBoundingClientRect();

    let left = rect.left + rect.width / 2 - tip.width / 2;
    left = Math.min(Math.max(margin, left), window.innerWidth - tip.width - margin);

    let top = rect.bottom + gap;
    if (top + tip.height > window.innerHeight - margin) top = rect.top - tip.height - gap;
    if (top < margin) top = margin;

    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;
    const mySeq = ++seq;
    card.classList.remove('visible');
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (mySeq === seq && card.matches(':popover-open')) card.classList.add('visible');
      })
    );
  }

  function hide(): void {
    clearTimeout(timer);
    clearTimeout(hideTimer);
    seq++;
    card.classList.remove('visible');
    hideTimer = setTimeout(() => {
      if (!card.classList.contains('visible') && card.matches(':popover-open')) card.hidePopover();
    }, 140);
  }

  function schedule(trigger: HTMLElement): void {
    clearTimeout(timer);
    const delay = trigger.dataset.arktipKind === 'article' ? ARTICLE_HOVER_MS : HOVER_MS;
    timer = setTimeout(() => show(trigger), delay);
  }

  document.addEventListener('pointerover', (event) => {
    const target = (event.target as Element).closest?.(SELECTOR);
    if (target instanceof HTMLElement) schedule(target);
  });
  document.addEventListener('pointerout', (event) => {
    const from = (event.target as Element).closest?.(SELECTOR);
    const to = (event.relatedTarget as Element | null)?.closest?.(SELECTOR);
    if (from && from !== to) hide();
  });
  document.addEventListener('focusin', (event) => {
    const target = (event.target as Element).closest?.(SELECTOR);
    if (target instanceof HTMLElement) show(target);
  });
  document.addEventListener('click', (event) => {
    const target = (event.target as Element).closest?.(SELECTOR);
    if (target?.dataset.arktipKind === 'article') return;
    if (target?.closest('a')) event.preventDefault();
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hide();
  });
  window.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
}
