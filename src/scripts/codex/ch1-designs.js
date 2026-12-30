// Chapter one of /codex, styled like character creation. Two steps, no side panel:
// 1) pick your character, 2) run Ark Booster with your shortlist.
// The old chapter ([data-ch1-current] in codex.astro) stays in the markup, hidden, until we decide what to keep from it.
import { LOCK, CAN, TRIAL, WARN, CLASSES, TYPE, RANGE, EMBLEM } from './booster.js';
import { LayerVideo } from '../../lib/showcase/video';
import { initArkTooltip } from '../../lib/arkTooltip';
import { mountQuiz } from '../class-quiz';

const screen = document.querySelector('[data-screen="class"]');
const root = screen?.querySelector('[data-ch1-design]');
const current = screen?.querySelector('[data-ch1-current]');

// ─── Shared content and state ───
const ENG = (n) => `https://cdn.ags.lol/icon/${n}.png`;
const DPS_TYPES = [
  { id: 'hitMaster', name: 'Hit Master', engraving: 'Hit Master', icon: ENG('ability_233'), text: 'No positional requirements. They deal the same damage wherever they stand.' },
  { id: 'back', name: 'Back Attacker', engraving: 'Ambush Master', icon: ENG('buff_148'), text: 'Need to hit the boss\'s back with their skills to deal full damage.' },
  { id: 'front', name: 'Front Attacker', engraving: 'Master Brawler', icon: ENG('ability_224'), text: 'Hit from the front, the most dangerous spot, so they\'re built extra tanky with ways to ignore attacks.' },
];
const ROLE = {
  dps: { name: 'DPS', per: 3, text: 'Deals the damage. Three in every party of four.', more: 'If you\'re unsure, start here and make a Support as an alt later.' },
  support: { name: 'Support', per: 1, text: 'Buffs, shields and heals the party. One in every party of four.', more: 'Supports are geared entirely differently from DPS.' },
};
const NEXT = '<a class="ab-next" href="#early">Next chapter <span>→</span></a>';
const MIN = 3, MAX = 5, KEY = 'codex-shortlist';
const STEPS = [['pick', 'Pick your character', 'Choose a role, then up to three classes to try.'], ['run', 'Ark Booster', 'Try your shortlist before your class locks in.']];

const st = { role: 'dps', likes: [], f: {}, cls: null, build: null, part: 'pick', step: 0, spec: 0, main: null, quiz: false };
let store = { picks: [], checks: {}, slots: MIN, roles: {}, specs: {} };
try { store = { ...store, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* keep empty */ }
store.picks = store.picks.filter((id) => CLASSES.some((c) => c.id === id));
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* private mode */ } };
const byId = (id) => CLASSES.find((c) => c.id === id);
const picked = (id) => store.picks.includes(id);
store.slots = Math.max(MIN, Math.min(MAX, store.slots || MIN, MAX), store.picks.length);
const full = () => store.picks.length >= store.slots;
function togglePick(id) {
  if (picked(id)) store.picks = store.picks.filter((x) => x !== id);
  else if (!full()) {
    store.picks.push(id);
    store.roles[id] = st.role;
    // Remember the spec on screen, by name, so it survives data changes.
    const specs = roleSpecs(byId(id));
    (store.specs ||= {})[id] = specs[Math.min(st.spec, specs.length - 1)].label;
  }
  if (!picked(st.main)) st.main = null;
  save();
}
const sup = () => st.role === 'support';
const inRole = (c) => c.specs.some((s) => s.support === sup());
const roleSpecs = (c) => c.specs.filter((s) => s.support === sup());
const likes = () => (sup() ? [] : st.likes);
// Playstyle filters, from the scores the class quiz uses (src/lib/playstyle.ts). DPS only: there are four supports.
// Options in one filter match any of them; filters combine. Specs with no scores yet never match.
const FILTERS = [
  { id: 'range', name: 'Range', text: 'How close to the boss you fight.', options: [
    { id: 'melee', name: 'Melee', icon: ENG('buff_83'), text: 'Fights up close, right next to the boss.', test: (s) => s.range === 'melee' },
    { id: 'ranged', name: 'Ranged', icon: ENG('buff_136'), text: 'Fights from a step away or further, with more room to see attacks coming.', test: (s) => !!s.range && s.range !== 'melee' },
  ] },
  { id: 'cx', name: 'Complexity', text: 'How much the class asks you to keep track of.', options: [
    { id: 'simple', name: 'Simple', level: 1, text: 'Few moving parts. Easy to pick up, with room to master later.', test: (s) => s.complexity <= 2 },
    { id: 'some', name: 'Some depth', level: 2, text: 'A few things to keep track of, without the homework.', test: (s) => s.complexity === 3 },
    { id: 'deep', name: 'Lots to manage', level: 3, text: 'A deep kit with gauges, stances or setups to juggle.', test: (s) => s.complexity >= 4 },
  ] },
  { id: 'dmg', name: 'Damage', text: 'Whether the damage comes steadily or in big moments.', options: [
    { id: 'steady', name: 'Steady', icon: ENG('ability_239'), text: 'Damage spread evenly across the fight, so one missed skill costs little.', test: (s) => s.burst <= 2 },
    { id: 'burst', name: 'Big bursts', icon: ENG('ability_236'), text: 'Saves up for huge moments. Landing them matters a lot.', test: (s) => s.burst >= 4 },
  ] },
  { id: 'mob', name: 'Movement', text: 'How easily the class gets around the boss.', options: [
    { id: 'mobile', name: 'Very mobile', icon: ENG('ability_232'), text: 'Plenty of dashes and movement skills to get around the boss.', test: (s) => s.mobility >= 4 },
  ] },
];
const active = () => sup() ? [] : FILTERS.map((g) => g.options.filter((o) => st.f[g.id]?.includes(o.id))).filter((o) => o.length);
const fits = (s) => (!likes().length || likes().includes(s.style)) && active().every((opts) => opts.some((o) => s.range && o.test(s)));
const filtering = () => likes().length || active().length;
const matches = (c) => !filtering() || roleSpecs(c).some(fits);
const meter = (n) => `<span class="dF-meter" aria-hidden="true">${[1, 2, 3].map((k) => `<i${k <= n ? ' class="on"' : ''}></i>`).join('')}</span>`;
// Filter heading with its description behind an (i)
const head = (name, text) => `<small class="dF-head">${name}<span class="dF-info" tabindex="0" aria-label="About ${name}">i<span class="dx-tip" role="tooltip"><b>${name}</b>${text}</span></span></small>`;
const tip = (name, text, kick = '') => `<span class="dx-tip" role="tooltip"><b>${name}</b>${kick ? `<small>${kick}</small>` : ''}${text}</span>`;
const pool = () => { const all = CLASSES.filter(inRole); return [...all.filter(matches), ...all.filter((c) => !matches(c))]; };
const groups = (list) => [...new Set(list.map((c) => c.group))].map((g) => [g, list.filter((c) => c.group === g)]);
const pos = (c) => c.portrait ? `${Math.round(c.portrait.x * 100)}% ${Math.round(c.portrait.y * 100)}%` : '70% 25%';
const checklist = (c) => [...c.specs.map((s) => `Play <b>${s.label}</b>${s.support ? ' (support)' : ''}`), 'Try a style with the Ark Grid from Chapter 2'];
const doneCount = (c) => checklist(c).filter((_, k) => store.checks[c.id]?.[k]).length;
const typeTag = (s) => s.support ? '<span class="sup">Support</span>' : TYPE[s.style] ? `<span class="type">${TYPE[s.style]}</span>` : '';
const tags = (s) => `<div class="sl-tags">${typeTag(s)}${RANGE[s.range] ? `<span>${RANGE[s.range]}</span>` : ''}</div>`;
const typesFor = (c, support) => [...new Set(c.specs.filter((s) => s.support === support).map((s) => s.support ? 'Support' : TYPE[s.style]).filter(Boolean))].join(' · ');
const types = (c) => typesFor(c, sup());
// A shortlisted class keeps the role it was picked for: Paladin picked as a Support stays green.
const pickedSup = (c) => (store.roles?.[c.id] ?? (c.specs.every((s) => s.support) ? 'support' : 'dps')) === 'support';
const SUP_MARK = '<span class="role-mark support" aria-hidden="true"></span>';
const canChips = (s) => `<div class="abs-can"><small>${s.lock ? 'After this' : 'Can change here'}</small>${CAN.map(([k, l]) => s.locked?.includes(k) ? `<span class="bad">${LOCK}${l}</span>` : s.can[k] ? `<span class="ok">✓ ${l}</span>` : `<span class="off">${l}</span>`).join('')}</div>`;
const warnList = () => `<ul class="ab-warn">${WARN.map(([b, t]) => `<li><b>${b}</b> ${t}</li>`).join('')}</ul>`;
const addBtn = (c, label = 'Add to shortlist') => `<button type="button" class="btn dx-add" data-add="${c.id}" aria-pressed="${picked(c.id)}"${!picked(c.id) && full() ? ' disabled' : ''}>${picked(c.id) ? '✓ On your shortlist' : full() ? 'Shortlist full' : `+ ${label}`}</button>`;
function checksHTML(c) {
  const items = checklist(c);
  return `<div class="sl-check"><small>Test drive <em>${doneCount(c)}/${items.length}</em></small>${items.map((t, k) => `<label><input type="checkbox" data-chk="${c.id}" data-k="${k}"${store.checks[c.id]?.[k] ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
}

// ─── Step 1 pieces ───
const roleCards = (cls = '') => `<div class="dx-roles ${cls}">${Object.entries(ROLE).map(([id, r]) => `<button type="button" data-role="${id}" aria-pressed="${st.role === id}"><span class="dx-party">${[0, 1, 2, 3].map((k) => `<span class="role-mark ${k < 3 ? 'dps' : 'support'}${(id === 'dps') === (k < 3) ? ' on' : ''}"></span>`).join('')}</span><b>${r.name}</b><span class="dx-tip" role="tooltip"><b>${r.name}</b>${r.text} ${r.more}</span></button>`).join('')}</div>`;
// The spec saved with a pick, falling back to the first spec of its role.
function choiceOf(c) {
  const specs = c.specs.filter((s) => s.support === pickedSup(c));
  return { specs, s: specs.find((x) => x.label === store.specs?.[c.id]) ?? specs[0] };
}
// Spec on the shortlist card, with its flags for planning and a button to switch to the other spec.
const flagsOf = (s) => [
  s.support ? '<span class="sup">Support</span>' : TYPE[s.style] ? `<span class="type">${TYPE[s.style]}</span>` : '',
  RANGE[s.range] ? `<span>${RANGE[s.range]}</span>` : '',
  ...FILTERS.flatMap((g) => g.id === 'range' ? [] : g.options.filter((o) => s.range && o.test(s)).map((o) => `<span>${o.name}</span>`)),
].join('');
function slotSpec(c) {
  const { specs, s } = choiceOf(c), other = specs.find((x) => x !== s);
  return `<div class="dx-sspec">
    <span class="nm">${s.icon ? `<img src="${s.icon}" alt="">` : ''}<b>${s.label}</b>${other ? `<button type="button" class="dx-sswap" data-swap-spec="${c.id}" data-to="${c.specs.indexOf(other)}" aria-label="Switch to ${other.label}" title="Switch to ${other.label}">⇄</button>` : ''}</span>
    <div class="dx-sflags">${flagsOf(s) || '<span class="off">Details on the way</span>'}</div>
  </div>`;
}
const slots = (cls = '') => `<div class="dx-slots ${cls}" style="--n:${store.slots + (store.slots < MAX ? 1 : 0)}">${Array.from({ length: store.slots }, (_, n) => n).map((n) => { const c = byId(store.picks[n]); return c ? `<div class="dx-slot${pickedSup(c) ? ' sup' : ''}" style="--accent:${c.accent}"><img src="${EMBLEM(c.id)}" alt=""><span class="dx-sname"><b>${pickedSup(c) ? `${SUP_MARK}<span class="visually-hidden">Support: </span>` : ''}${c.name}</b></span>${slotSpec(c)}<button type="button" class="sl-x" data-add="${c.id}" aria-label="Remove ${c.name}">×</button></div>` : `<div class="dx-slot empty"><i>${n + 1}</i>Empty slot${n >= MIN && n === store.slots - 1 ? '<button type="button" class="sl-x" data-slots="-1" aria-label="Remove this slot">×</button>' : ''}</div>`; }).join('')}${store.slots < MAX ? '<button type="button" class="dx-slot more" data-slots="1"><i>+</i>Add a slot</button>' : ''}</div>`;

// ─── Step 2 pieces ───
const chip = (c) => `<span class="dx-chip" style="--accent:${c.accent}"><img src="${EMBLEM(c.id)}" alt="">${c.name}</span>`;
function runYou(i) {
  const mine = store.picks.map(byId);
  if (!mine.length) return `<div class="dx-empty">Your shortlist is empty. <button type="button" data-part="pick">Pick your classes first →</button></div>`;
  const [first, ...rest] = mine;
  switch (i) {
    case 0: return `<p>Create a <b>${first.name}</b>, your first pick, and choose Ark Booster.${rest.length ? ` You can switch to ${rest.map((c) => `<b>${c.name}</b>`).join(' and ')} later.` : ''}</p><div class="dx-chips">${mine.map(chip).join('')}</div>`;
    case 1: return `<p>Fight Kazeros as <b>${first.name}</b>. Get a feel for its counter, stagger and Just Guard. If it doesn't click, open the ESC menu and switch.</p><div class="dx-chips">${mine.map(chip).join('')}</div>`;
    case 2: return `<p>Play at least one request on each class. Class Change is at the bottom of the request screen.</p><div class="dx-chips">${mine.map(chip).join('')}</div>`;
    case 3: return `<div class="dx-cols">${mine.map((c) => `<div class="dx-mini" style="--accent:${c.accent}"><header><img src="${EMBLEM(c.id)}" alt=""><b>${c.name}</b></header>${c.specs.map((s) => `<div class="mi-style"><b>${s.label}</b>${s.builds.length ? `<span>${s.builds.map((b) => b.label).join(' · ')}</span>` : '<span>Builds on the way</span>'}</div>`).join('')}</div>`).join('')}</div>`;
    case 4: return `<div class="dx-cols">${mine.map((c) => `<div class="dx-mini" style="--accent:${c.accent}"><header><img src="${EMBLEM(c.id)}" alt=""><b>${c.name}</b></header>${checksHTML(c)}</div>`).join('')}</div>`;
    default: { const main = byId(st.main); return `<div class="dx-final">${mine.map((c) => `<button type="button" data-main="${c.id}" aria-pressed="${st.main === c.id}" style="--accent:${c.accent}">${c.art ? `<img class="art" src="${c.art}" alt="" style="object-position:${pos(c)}">` : ''}<img class="emb" src="${EMBLEM(c.id)}" alt=""><b>${c.name}</b><small>${doneCount(c)}/${checklist(c).length} tested</small></button>`).join('')}</div>
      ${main ? `<div class="dx-locked" style="--accent:${main.accent}">${LOCK}<span><b>${main.name}</b> it is. Confirm the popup and your adventure starts on the Aldebaran Sea.</span></div>` : '<p class="dx-hint">Pick the one you\'d rather play every day.</p>'}`; }
  }
}
const YOU = ['Start with your first pick', 'Feel out the class', 'Switch between your picks', 'Try their styles and Ark Grids', 'Narrow it down', 'Lock in your main'];
function runInfo(s, i) {
  return `<div class="ri"><div class="ri-head"><small>${s.kick}</small><h4>${s.name}</h4>${s.reported ? '<span class="abs-flag">Player reports</span>' : ''}</div>
    <p>${s.text}</p>${canChips(s)}${s.where ? `<div class="abs-where"><small>Where</small>${s.where}</div>` : ''}${s.tip ? `<p class="abs-tip">${s.tip}</p>` : ''}${s.warn ? `<div class="callout"><small>Watch out</small>${s.warn}</div>` : ''}</div>
    <div class="ry"><small>With your shortlist</small><h5>${YOU[i]}</h5>${runYou(i)}</div>`;
}

// ─── Chapter 1 ───
// Other places to read up on classes. The tier list is hidden on the site until it's updated for the patch.
const RESOURCES = [
  { name: 'Tier list', text: 'Where each spec stands right now, with notes on why.', soon: true },
  { name: 'Class showcase', text: 'Every class with its art, specs and playstyle.', href: '/' },
  { name: 'Content Creators', text: 'Class showcases and tier lists for new players.', href: '/creators/' },
  { name: 'Mokokompendium', text: 'In-depth class guides from the community.', href: 'https://mokokompendium.pages.dev/', ext: true },
  { name: 'Logs', text: 'How every spec performs in real raids.', href: 'https://lostark.bible', ext: true },
];
const HELP = `<div class="dF-help">
  <button type="button" class="dF-quiz" data-quiz-open><span class="q">?</span><span><b>Unsure what class to start with?</b><small>Take our character selection quiz to get a recommendation for what classes you might like.</small></span><em>Take the quiz →</em></button>
  <details class="dF-res"><summary>Other resources</summary><ul>${RESOURCES.map((r) => `<li>${r.soon ? `<span class="soon"><b>${r.name}<i>Soon</i></b><small>${r.text}</small></span>` : `<a href="${r.href}"${r.ext ? ' target="_blank" rel="noopener noreferrer"' : ''}><b>${r.name}${r.ext ? ' ↗' : ''}</b><small>${r.text}</small></a>`}</li>`).join('')}</ul></details>
</div>`;
// Step 1 looks like the in-game character creation: a big stage for the class, the roster below it.
// Step 2 is a row of chapter cards you scroll through.
function renderF() {
  const list = pool();
  // Nothing selected (first visit, or after switching role): show a random class that fits the filters.
  if (!st.cls || !list.some((c) => c.id === st.cls)) {
    const fit = list.filter(matches), from = fit.length ? fit : list;
    st.cls = from[Math.floor(Math.random() * from.length)]?.id;
  }
  // The step tabs (STEPS) and step 2 (fRun) are parked until we come back to Ark Booster.
  root.innerHTML = `<div class="dF-mode${st.anim ? ` anim-${st.anim}` : ''}">${st.quiz ? fQuiz() : fPick()}</div>`;
  st.anim = null;
  if (st.quiz) { root.querySelector('[data-quiz-slot]').replaceWith(quizRoot); drawQuizResults(); return; }
  const c = byId(st.cls), specs = roleSpecs(c), s = specs[Math.min(st.spec, specs.length - 1)];
  syncVideo(s.builds.length ? buildOf(s).video : s.video);
}
// ─── Ark Grid builds, as in the home page showcase (BuildPicker.astro) ───
// Summary with its skill chips, rendered by RichText in codex.astro; the plain text if it is missing.
function richSummary(b) {
  const src = document.querySelector(`[data-rich="${CSS.escape(b.id)}"]`);
  if (!src) return b.summary ? `<p>${b.summary}</p>` : '';
  const copy = src.cloneNode(true);
  copy.querySelectorAll('script').forEach((x) => x.remove());
  copy.removeAttribute('data-rich');
  return copy.outerHTML;
}
const buildOf = (s) => s.builds[st.build ?? s.builds.findIndex((b) => b.recommended)] ?? s.builds[0];
const coresHTML = (slots) => slots.length ? `<ul class="dF-cores" aria-label="Ark Grid cores">${slots.map((sl) => `<li data-slot="${sl.type}">${sl.options[0].image ? `<img src="${sl.options[0].image}" alt="">` : ''}${sl.options.map((o, n) => `${n ? '<span class="or">or</span>' : ''}<b${o.key ? ` data-arktip-id="${o.key}" data-arktip-kind="core" tabindex="0"` : ''}>${o.name}</b>`).join('')}</li>`).join('')}</ul>` : '';
const ratingsHTML = (rows) => rows.length ? `<div class="dF-rates">${rows.map((r) => `<div><span>${r.label}</span><span class="tr"><span style="width:${r.value * 10}%;background:linear-gradient(90deg, color-mix(in srgb, ${r.color} 70%, #000), ${r.color})"></span></span><span>${r.value}/10</span></div>`).join('')}</div>` : '';
function buildPanel(s) {
  if (!s.builds.length) return `<p class="dF-soon"><span class="kw grid">Ark Grid</span> builds for ${s.label} are on the way.</p>`;
  const b = buildOf(s);
  return `<div class="dF-builds"><small><span class="kw grid">Ark Grid</span> builds</small>
    <div class="dF-blist" role="group" aria-label="${s.label} Ark Grid builds">${s.builds.map((x, k) => `<button type="button" data-build="${k}" aria-pressed="${x === b}">${x.icon ? `<img src="${x.icon}" alt="">` : ''}<span>${x.label}</span>${x.recommended ? '<i title="Recommended">★</i>' : ''}</button>`).join('')}</div>
    <div class="dF-bdetail">${richSummary(b)}${coresHTML(b.cores)}${ratingsHTML(b.ratings)}</div></div>`;
}

// ─── Background clip, as in the home page showcase. Kept across redraws while it stays the same. ───
const MOTION_KEY = 'showcase-motion';
function motionOn() {
  try { const v = localStorage.getItem(MOTION_KEY); if (v) return v === 'on'; } catch { /* storage blocked */ }
  return !matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData;
}
let clip = null;
function syncVideo(base) {
  const slot = root.querySelector('[data-bg]'), stage = slot?.closest('.dF-stage');
  if (!slot) return;
  if (clip && clip.base === base) { slot.replaceWith(clip.layer); stage.classList.toggle('has-video', clip.ok); return; }
  clip?.player.dispose();
  clip = null;
  if (!base) return;
  const c = { base, layer: slot, ok: true };
  c.player = new LayerVideo(slot, base, motionOn(), { onPlaying() {}, onMissing() { c.ok = false; c.layer.closest('.dF-stage')?.classList.remove('has-video'); } });
  stage.classList.add('has-video');
  clip = c;
}

// Quiz mode: the quiz takes the place of the showcase and the roster, with the shortlist in its own section below.
function fQuiz() {
  return `<section class="dF-qstage" aria-label="Class quiz">
      <div class="dF-qhead"><small>Class quiz</small><button type="button" data-quiz-close>← Back to the classes</button></div>
      <div data-quiz-slot></div>
    </section>
    <section class="dF-short dF-qshort" aria-label="Your shortlist"><h4>Your shortlist <em>${store.picks.length}/${store.slots}</em></h4>${slots('char')}</section>`;
}
function fPick() {
  const list = pool();
  const c = byId(st.cls), specs = roleSpecs(c), s = specs[Math.min(st.spec, specs.length - 1)];
  return `<div class="dF-stage" style="--accent:${c.accent}">
      ${c.art ? `<img class="bg" src="${c.art}" alt="" style="object-position:${pos(c)}">` : ''}
      <div class="dF-video" data-bg></div>
      ${HELP}
      <div class="dF-over">
        <div class="dF-title"><img src="${EMBLEM(c.id)}" alt=""><span><small>${c.group}</small>${c.name}</span></div>
        <div class="dF-styles" role="tablist">${specs.map((x, k) => `<button type="button" role="tab" data-spec="${k}" aria-selected="${x === s}"${x.support ? ' class="sup"' : ''}>${x.icon ? `<img src="${x.icon}" alt="">` : ''}${x.support ? `${SUP_MARK}<span class="visually-hidden">Support: </span>` : ''}${x.label}</button>`).join('')}</div>
        <div class="dF-style">${tags(s)}${s.identity || s.tagline ? `<p>${s.identity || s.tagline}</p>` : ''}</div>
        ${buildPanel(s)}
        <div class="dF-act">${addBtn(c)}${s.builds.length && buildOf(s).href ? `<a href="${buildOf(s).href}">View ${buildOf(s).label} guide →</a>` : c.guide ? `<a href="/guides/${c.id}/">${c.name} guide →</a>` : ''}</div>
        <span class="dx-lock">${LOCK}Styles swap any time. The class locks when Ark Booster ends.</span>
      </div>
      <div class="dF-short"><h4>Your shortlist <em>${store.picks.length}/${store.slots}</em>${s.video || s.builds.some((b) => b.video) ? `<button type="button" class="dF-motion" data-motion aria-label="${motionOn() ? 'Pause' : 'Play'} the gameplay clip" title="${motionOn() ? 'Pause' : 'Play'} the gameplay clip">${motionOn() ? '❚❚' : '▶'}</button>` : ''}</h4>${slots('char')}</div>
    </div>
    <div class="dF-roster">
      <div class="dF-filters">${roleCards('mini')}${sup() ? '<p class="dF-none">Supports don\'t need any more filters: there are only four of them, so try them all.</p>' : `
        <div class="dF-fg" data-g="play">${head('Playstyle', 'Where you stand to deal full damage to the boss.')}<div>${DPS_TYPES.map((t) => `<button type="button" data-like="${t.id}" aria-pressed="${st.likes.includes(t.id)}"><img src="${t.icon}" alt="">${t.name}${tip(t.name, t.text, t.engraving)}</button>`).join('')}</div></div>
        ${FILTERS.map((g) => `<div class="dF-fg" data-g="${g.id}">${head(g.name, g.text)}<div>${g.options.map((o) => `<button type="button" data-filter="${g.id}" data-opt="${o.id}" aria-pressed="${!!st.f[g.id]?.includes(o.id)}">${o.level ? meter(o.level) : `<img src="${o.icon}" alt="">`}${o.name}${tip(o.name, o.text)}</button>`).join('')}</div></div>`).join('')}
        <div class="dF-count">${filtering() ? `<b>${list.filter(matches).length}</b> of ${list.length} classes match <button type="button" data-clear>Clear filters</button>` : `${list.length} classes`}</div>`}</div>
      <div class="dF-classes">${groups(list).map(([g, cs]) => `<div><small>${g}</small><div>${cs.map((x) => `<button type="button" data-cls="${x.id}" aria-pressed="${x.id === c.id}" class="${matches(x) ? '' : 'dim'}" title="${x.name}" style="--accent:${x.accent}"><img src="${EMBLEM(x.id)}" alt="${x.name}">${picked(x.id) ? '<i>✓</i>' : ''}</button>`).join('')}</div></div>`).join('')}</div>
    </div>
`;
}
function fRun() {
  return `<p class="dx-lead">Ark Booster takes a new character to item level 1725. Until the very end you can switch class and style as often as you like, so use it to test drive your shortlist.</p>
    <div class="dF-rail"><button type="button" class="dF-arr" data-scrollby="-1" aria-label="Previous">‹</button><ol class="dF-cards" data-rail>${TRIAL.map((s, k) => `<li class="${s.lock ? 'lock' : ''}"><span class="d">${s.lock ? LOCK : k + 1}</span>${runInfo(s, k)}</li>`).join('')}</ol><button type="button" class="dF-arr" data-scrollby="1" aria-label="Next">›</button></div>
    <h3 class="dx-h">Before you start</h3>${warnList()}${NEXT}`;
}

// ─── The class quiz, inside the showcase card. Its results can go straight on the shortlist. ───
const quizRoot = document.querySelector('[data-quiz-holder] [data-quiz]');
let quiz = null, quizResults = null;
const TAGS = ['Best match', 'Second match', 'Third match'];
const quizClass = (id) => byId(id.split('/')[0]);
// What a result's shortlist button does: add, already there, use this spec instead, or no room.
function quizState(id) {
  const c = quizClass(id), { label, role } = { label: quizResults.data.cards[id].label, role: quizResults.data.specs[id].role };
  if (!c) return 'none';
  if (picked(c.id)) return store.specs?.[c.id] === label && (store.roles[c.id] || 'dps') === role ? 'on' : 'swap';
  return store.picks.length >= MAX ? 'full' : 'add';
}
function quizAdd(id, toggle = true) {
  const c = quizClass(id), { label } = quizResults.data.cards[id], { role } = quizResults.data.specs[id];
  const now = quizState(id);
  if (now === 'none' || now === 'full') return;
  if (now === 'on') { if (toggle) store.picks = store.picks.filter((x) => x !== c.id); }
  else {
    if (now === 'add') {
      if (full()) store.slots = Math.min(MAX, store.slots + 1);
      store.picks.push(c.id);
    }
    store.roles[c.id] = role;
    (store.specs ||= {})[c.id] = label;
  }
  save();
}
const QBTN = { add: '+ Add to shortlist', on: '✓ On your shortlist', swap: '⇄ Use this spec', full: 'Shortlist full' };
function drawQuizResults() {
  if (!quizResults) return;
  const { results, wildCard, data, role, container } = quizResults;
  const rows = [...results.map((r, k) => [r, TAGS[k] || (role === 'support' ? 'Fourth match' : 'Also worth a look')]), ...(wildCard ? [[wildCard, 'Wild card']] : [])];
  const top = results.slice(0, 3).filter((r) => quizClass(r.id));
  const todo = top.filter((r) => quizState(r.id) !== 'on');
  container.innerHTML = `<div class="cqe-all"><span>Save your matches to the shortlist below, then try them in <b class="kw ab">Ark Booster</b>.</span>${top.length ? `<button type="button" class="cq-button" data-qall${todo.length ? '' : ' disabled'}>${todo.length ? `Add top ${top.length} to shortlist` : `Top ${top.length} are on your shortlist`}</button>` : ''}</div>
    <ol class="cqe-list">${rows.map(([r, tag], k) => {
      const card = data.cards[r.id], c = quizClass(r.id), state = quizState(r.id);
      return `<li class="cqe-row${k === 0 ? ' best' : ''}${tag === 'Wild card' ? ' wild' : ''}${data.specs[r.id].role === 'support' ? ' sup' : ''}" style="--accent:${card.accent}">
        <img class="em" src="${card.emblem}" alt="">
        <span class="nm"><small>${tag}</small><b>${card.title}</b><span class="sp">${card.icon ? `<img src="${card.icon}" alt="">` : ''}${card.label}</span></span>
        <p>${card.identity}</p>
        <span class="acts">${c ? `<button type="button" class="cq-link" data-qview="${r.id}">View</button><button type="button" class="cqe-add ${state}" data-qadd="${r.id}" aria-pressed="${state === 'on'}"${state === 'full' ? ' disabled' : ''}>${QBTN[state]}</button>` : ''}</span>
      </li>`;
    }).join('')}</ol>`;
}
// Fades the current layout out, then draws the other one, which fades in.
let switching = false;
function switchMode(quizOn, after) {
  if (switching) return;
  switching = true;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.firstElementChild?.classList.add('anim-out');
  setTimeout(() => {
    switching = false;
    st.quiz = quizOn;
    st.anim = 'in';
    clip?.player.setPlaying(!quizOn && motionOn());
    draw();
    after?.();
    const top = root.getBoundingClientRect().top;
    if (top < 0 || top > innerHeight * 0.4) scrollBy({ top: top - 90, behavior: reduce ? 'auto' : 'smooth' });
  }, reduce ? 0 : 220);
}
function openQuiz() { switchMode(true, startQuiz); }
function startQuiz() {
  quiz ||= mountQuiz(quizRoot, { embedded: true, storageKey: 'codex-class-quiz', onResults(r) { quizResults = r; drawQuizResults(); } });
  quiz.setRole(st.role);
  quizRoot.querySelector('[data-view]:not([hidden]) [data-head]')?.focus({ preventScroll: true });
}

// ─── Shared events ───
const draw = () => renderF();
root?.addEventListener('click', (e) => {
  const t = (sel) => e.target.closest(sel);
  let x;
  if (t('[data-quiz-open]')) { openQuiz(); return; }
  if (t('[data-quiz-close]')) { switchMode(false, () => root.querySelector('[data-quiz-open]')?.focus({ preventScroll: true })); return; }
  if ((x = t('[data-qadd]'))) { quizAdd(x.dataset.qadd); draw(); root.querySelector(`[data-qadd="${CSS.escape(x.dataset.qadd)}"]`)?.focus(); return; }
  if ((x = t('[data-qall]'))) { quizResults.results.slice(0, 3).forEach((r) => quizAdd(r.id, false)); draw(); return; }
  if ((x = t('[data-qview]'))) {
    const id = x.dataset.qview, c = quizClass(id), { label } = quizResults.data.cards[id];
    switchMode(false);
    st.role = quizResults.data.specs[id].role; st.cls = c.id; st.build = null;
    st.spec = Math.max(0, roleSpecs(c).findIndex((s) => s.label === label));
    return;
  }
  // The quiz's own buttons (it uses data-role too).
  if (t('[data-quiz]')) return;
  if ((x = t('[data-scrollby]'))) { const r = root.querySelector('[data-rail]'); r.scrollBy({ left: Number(x.dataset.scrollby) * r.firstElementChild.offsetWidth * 1.05, behavior: 'smooth' }); return; }
  if ((x = t('[data-part]'))) { st.part = x.dataset.part; draw(); root.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if ((x = t('[data-role]'))) { st.role = x.dataset.role; st.cls = null; st.spec = 0; st.build = null; }
  else if ((x = t('[data-filter]'))) { const g = x.dataset.filter, o = x.dataset.opt, cur = st.f[g] || []; st.f[g] = cur.includes(o) ? cur.filter((v) => v !== o) : [...cur, o]; }
  else if ((x = t('[data-clear]'))) { st.likes = []; st.f = {}; }
  else if ((x = t('[data-like]'))) { const id = x.dataset.like; st.likes = st.likes.includes(id) ? st.likes.filter((l) => l !== id) : [...st.likes, id]; }
  else if ((x = t('[data-slots]'))) { store.slots = Math.max(MIN, Math.min(MAX, store.slots + Number(x.dataset.slots), MAX)); save(); }
  else if ((x = t('[data-add]'))) { togglePick(x.dataset.add); }
  else if ((x = t('[data-main]'))) { st.main = x.dataset.main; }
  else if ((x = t('[data-spec]'))) { st.spec = +x.dataset.spec; st.build = null; }
  else if ((x = t('[data-swap-spec]'))) { (store.specs ||= {})[x.dataset.swapSpec] = byId(x.dataset.swapSpec).specs[+x.dataset.to].label; save(); }
  else if ((x = t('[data-build]'))) { st.build = +x.dataset.build; }
  else if ((x = t('[data-motion]'))) { const on = !motionOn(); try { localStorage.setItem(MOTION_KEY, on ? 'on' : 'off'); } catch { /* storage blocked */ } clip?.player.setPlaying(on); }
  else if ((x = t('[data-cls]'))) { const id = x.dataset.cls; st.cls = id || null; st.spec = 0; st.build = null; }
  else if ((x = t('[data-stp]'))) { st.step = Math.max(0, Math.min(TRIAL.length - 1, +x.dataset.stp)); }
  else return;
  draw();
});
root?.addEventListener('change', (e) => {
  const c = e.target.closest('[data-chk]');
  if (!c) return;
  (store.checks[c.dataset.chk] ||= [])[+c.dataset.k] = c.checked;
  save();
  const box = c.closest('.sl-check'), all = box.querySelectorAll('[data-chk]');
  box.querySelector('em').textContent = `${[...all].filter((b) => b.checked).length}/${all.length}`;
});
initArkTooltip();
if (root) { root.hidden = false; current.hidden = true; root.className = 'dx dx-f'; draw(); }
