// Ark Booster on /codex: the trial window and test-drive shortlist (chapter one), and the route (chapter two).
// Facts follow the Korean 12/23/2026 patch notes, the official Ark Booster guide and event page, and player reports.

const LOCK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.5 7h9v7h-9z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
const CAN = [['class', 'Class'], ['style', 'Style'], ['look', 'Appearance'], ['grid', 'Ark Grid']];

// ─── Chapter one: what you can change at each step ───
const TRIAL = [
  { kick: 'Start', name: 'Create a character', can: { class: 1, style: 1, look: 1 },
    text: 'Pick any class and one of its two styles, then choose <b class="kw ab">Ark Booster</b> on the play style screen. Neither choice is final yet.',
    where: 'Character creation, then the play style screen' },
  { kick: 'Step 1', name: 'Scenario dungeon', can: { class: 1, style: 1, look: 1 },
    text: 'A recap of Part 1, then the final battle against Kazeros. It teaches movement, skills, stagger, counters and Just Guard, which makes it a good first feel for a class.',
    where: 'ESC menu: Class Change and Style Change',
    tip: 'Skipped if your roster already has a character at item level 1700 or higher.' },
  { kick: 'Requests', name: 'Chapter 1', can: { class: 1, style: 1, look: 1 },
    text: 'Short requests against real content: Chaos Rifts, guardians and the Cube. Switch class between requests to see how each one handles a proper fight.',
    where: 'Bottom of the request screen' },
  { kick: 'Requests', name: 'Chapter 2', can: { class: 1, style: 1, look: 1, grid: 1 }, reported: true,
    text: 'The first Chapter 2 request hands out an <b class="kw grid">Ark Grid</b> and gems. From here you can try each style with an Ark Grid in place, the closest you\'ll get to how a class plays at endgame.',
    where: 'Bottom of the request screen' },
  { kick: 'Requests', name: 'Chapter 3', can: { class: 1, style: 1, look: 1, grid: 1 },
    text: 'Narrow it down. Play the same requests on your last two picks, back to back, and keep the one you\'d rather play every day.',
    where: 'Bottom of the request screen' },
  { kick: 'Chapter 4', name: 'Lock in', lock: true, can: { style: 1, grid: 1 }, locked: ['class'],
    text: 'Clearing Chapter 4\'s final request ends Ark Booster. A popup asks you to confirm first, and once you do, your class is locked for good. Styles stay swappable at any time, as on every character.',
    where: 'The Ark Booster complete popup',
    warn: 'Free appearance changes end with Ark Booster. If you finish within a day of making the character, they end 24 hours after it was made.' },
];

const WARN = [
  ['Only a new character can change class.', 'A character that has already left Trixion can still use Ark Booster, but keeps its class. Want a different one? Make a new character.'],
  ['Spend your free ticket on a character you mean to keep.', 'Everyone gets one free ticket (in Korea, until March 17, 2027). More cost 47,900 Royal Crystals each.'],
  ['The lock is final.', 'After the confirm popup at the end of Chapter 4, Class Change is gone. Make sure you\'re on the class you want before you press it.'],
];

// ─── Chapter two: the route ───
const RISK = [
  ['매우 위험', 'Very dangerous', 'Can\'t enter', 'r4'],
  ['위험', 'Dangerous', '1 revive', 'r3'],
  ['적정', 'Appropriate', 'Unlimited revives', 'r2'],
  ['안전', 'Safe', 'Unlimited revives', 'r1'],
];
const CP_GOALS = [2000, 2500, 3250, 4000, 4500];
const stats = (rows) => `<div class="abs-stats">${rows.map(([v, k]) => `<div><b>${v}</b><small>${k}</small></div>`).join('')}</div>`;

const ROUTE = [
  { kick: 'Ark Booster', name: 'Start', extra: stats([['< 1725', 'Item level to qualify'], ['1 free', 'Ticket per person']]),
    text: '<b>New character:</b> press Create Character, then pick Ark Booster on the play style screen.<br><b>Existing character:</b> select it on the character screen and press Ark Booster Growth at the bottom. It has to be below item level 1725.',
    warn: 'The character screen also has a Jumping Growth (Trixion Pass) button. That\'s a different item from the Ark Booster ticket.' },
  { kick: 'Step 1', name: 'Scenario dungeon',
    text: 'A short recap video of Part 1 plays, then you fight the final battle with Kazeros while learning the basics: moving, skills, stagger, counters and Just Guard. Most of the screen is hidden and only the ESC menu works. A new character picks its name during the story.',
    tip: 'Skipped automatically if your roster has a character at item level 1700 or higher. The recap can be watched again later in the Memory Room.' },
  { kick: 'Step 2', name: 'Requests',
    extra: `<div class="abs-chapters">${[1, 2, 3, 4].map((n) => `<span><b>${n}</b>Chapter</span>`).join('')}</div>`,
    text: 'Open the World Map (M) and pick the Ark Booster tab. Requests come in four chapters, and each shows its goal and rewards before you go in. They pay growth materials, gold and gear, scaled to your Combat Power.',
    tip: 'Stuck below a Combat Power requirement? Hone, refine and infuse the gear the requests give you. See the <a href="#gear">Gearing</a> chapter.' },
  { kick: 'Step 2', name: 'Final requests',
    extra: `<div class="abs-risk">${RISK.map(([kr, en, rule, c]) => `<div class="${c}"><b lang="ko">${kr}</b><span>${en}</span><small>${rule}</small></div>`).join('')}</div>`,
    text: 'Each chapter ends in a final request, marked in red. Clearing it finishes the chapter and pays out any requests you skipped. Its risk tag follows your Combat Power and changes as you grow.',
    tip: 'Take it on once the tag reads 적정 (Appropriate). Strong players can go straight to each final request.' },
  { kick: 'Done', name: 'Arrive', extra: stats([['1725', 'Item level'], ['2,000+', 'Combat Power'], ['36', 'Relic cores'], ['17P', 'Legendary gems']]),
    text: 'Clearing Chapter 4\'s final request ends Ark Booster and drops you on the Aldebaran Sea. The Kadarum Islands story is marked complete and your Ark Grid is filled with Relic cores and Legendary gems. A popup asks you to confirm first: once you do, your <a href="#class">class is locked</a>.',
    tip: 'At 1725 you\'re inside the Plus range (1700 to 1740), so you can go straight on to Ark Booster Plus.' },
  { kick: 'Ark Booster Plus', name: 'Pick a character',
    text: 'Click Ark Booster Plus on the left of the minimap and pick a character at item level 1700 to 1740. It\'s one character per person, and rewards are the same whatever item level you start at.',
    tip: 'You can move Plus to another character in the 1700 to 1740 range once. Progress carries over.' },
  { kick: 'Ark Booster Plus', name: 'Missions',
    extra: `<div class="abs-ladder">${CP_GOALS.map((v, i) => `<span style="--i:${i}"><b>${v.toLocaleString('en-US')}</b><small>Stage ${i + 1}</small></span>`).join('')}</div>`,
    text: '<b>Main missions</b> pay a chest at each Combat Power goal. <b>Sub missions</b> pay smaller rewards for goals all over the game: honing, a Guardian Frontier clear, Paradise, raid gates, even fishing. When a main goal stalls, sub missions are where the missing materials come from.',
    tip: 'Premium (29,800 Royal Crystals) adds a second chest at every main goal. Rewards you earned but didn\'t claim are mailed when the event ends.' },
  { kick: 'Ark Booster Plus', name: 'Style Setup',
    text: 'A Plus character can set its skills, engravings, gems, Ark Passive and Ark Grid for a style in one click, including the basic setup for your class engraving. Change it as often as you like.',
    tip: 'Style Setup arranges what you already own. It doesn\'t hand out cores or gems.' },
];

const LIMITS = [
  ['You can\'t leave Ark Booster content', 'until it\'s finished.'],
  ['No Golden Compass or knowledge transfer', 'on a character in Ark Booster.'],
  ['Coupons and web events may be blocked', 'until you name your character.'],
  ['Appearance changes are free', 'the whole way through.'],
];

// ─── Stepper: a track of steps with one detail card ───
function canHTML(s) {
  return `<div class="abs-can"><small>${s.lock ? 'After this' : 'Can change here'}</small>${CAN.map(([k, l]) => s.locked?.includes(k) ? `<span class="bad">${LOCK}${l}</span>` : s.can[k] ? `<span class="ok">✓ ${l}</span>` : `<span class="off">${l}</span>`).join('')}</div>`;
}
function cardHTML(s, i, n) {
  return `<div class="abs-card${s.lock ? ' lock' : ''}">
    <div class="abs-head"><small>${s.kick}</small><h4>${s.name}</h4>${s.reported ? '<span class="abs-flag" title="From players\' runs, not the official notes">Player reports</span>' : ''}</div>
    <p>${s.text}</p>
    ${s.extra || ''}
    ${s.can ? canHTML(s) : ''}
    ${s.where ? `<div class="abs-where"><small>Where</small>${s.where}</div>` : ''}
    ${s.tip ? `<p class="abs-tip">${s.tip}</p>` : ''}
    ${s.warn ? `<div class="callout"><small>Watch out</small>${s.warn}</div>` : ''}
    <div class="abs-nav"><button type="button" data-nav="-1"${i ? '' : ' disabled'}>← Back</button><span>${i + 1} / ${n}</span><button type="button" data-nav="1"${i < n - 1 ? '' : ' disabled'}>Next →</button></div>
  </div>`;
}
function stepper(root, steps) {
  if (!root) return;
  let at = -1;
  root.innerHTML = `<ol class="abs-track" role="tablist" style="--n:${steps.length}">${steps.map((s, i) => `<li><button type="button" role="tab" data-i="${i}"${s.lock ? ' class="lock"' : ''}><span class="abs-dot">${s.lock ? LOCK : i + 1}</span><span class="abs-lbl"><small>${s.kick}</small>${s.name}</span></button></li>`).join('')}</ol><div class="abs-panel" aria-live="polite"></div>`;
  const panel = root.querySelector('.abs-panel'), track = root.querySelector('.abs-track');
  const show = (i) => {
    if (i === at || i < 0 || i >= steps.length) return;
    at = i;
    root.querySelectorAll('[data-i]').forEach((b) => { const k = +b.dataset.i; b.setAttribute('aria-selected', String(k === i)); b.classList.toggle('past', k < i); });
    track.style.setProperty('--fill', i / (steps.length - 1));
    panel.innerHTML = cardHTML(steps[i], i, steps.length);
    const li = track.querySelector(`[data-i="${i}"]`).parentElement;
    if (track.scrollWidth > track.clientWidth) track.scrollTo({ left: li.offsetLeft - track.clientWidth / 2 + li.offsetWidth / 2, behavior: 'smooth' });
  };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (b) return show(+b.dataset.i);
    const nav = e.target.closest('[data-nav]');
    if (nav) show(at + Number(nav.dataset.nav));
  });
  show(0);
}

const warnHTML = (rows) => rows.map(([b, t]) => `<li><b>${b}</b> ${t}</li>`).join('');

stepper(document.querySelector('[data-ab-stepper="trial"]'), TRIAL);
stepper(document.querySelector('[data-ab-stepper="route"]'), ROUTE);
const warnEl = document.querySelector('[data-ab-warn]');
if (warnEl) warnEl.innerHTML = warnHTML(WARN);

// ─── Test-drive shortlist ───
const CLASSES = JSON.parse(document.getElementById('codex-classes')?.textContent || '[]');
const TYPE = { back: 'Back Attacker', front: 'Front Attacker', hitMaster: 'Hit Master' };
const RANGE = { melee: 'Melee', short: 'Short range', medium: 'Mid range', long: 'Long range' };
const EMBLEM = (id) => `/images/showcase/emblems/${id}.webp`;
const MAX = 3, KEY = 'codex-shortlist';
const sl = document.querySelector('[data-sl]');
let state = { picks: [], checks: {} };
try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* keep the empty list */ }
state.picks = state.picks.filter((id) => CLASSES.some((c) => c.id === id));
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode */ } };
const role = () => document.querySelector('[data-screen="class"] [data-role-pick][aria-pressed="true"]')?.dataset.rolePick || 'dps';

function checklist(c) {
  return [...c.specs.map((s) => `Play <b>${s.label}</b>${s.support ? ' (support)' : ''}`), 'Try a style with the Ark Grid from Chapter 2'];
}
function slotHTML(c, n) {
  if (!c) return `<div class="sl-card empty"><span>${n + 1}</span>Pick a class below</div>`;
  const items = checklist(c), done = state.checks[c.id] || [];
  const count = items.filter((_, k) => done[k]).length;
  return `<article class="sl-card" style="--accent:${c.accent}">
    <header><img src="${EMBLEM(c.id)}" alt=""><div><small>${c.group}</small><b>${c.name}</b></div><button type="button" class="sl-x" data-drop="${c.id}" aria-label="Remove ${c.name}">×</button></header>
    <div class="sl-specs">${c.specs.map((s) => `<div class="sl-spec">
      <div class="sl-sh">${s.icon ? `<img src="${s.icon}" alt="">` : ''}<b>${s.label}</b></div>
      <div class="sl-tags">${s.support ? '<span class="sup">Support</span>' : TYPE[s.style] ? `<span class="type">${TYPE[s.style]}</span>` : ''}${RANGE[s.range] ? `<span>${RANGE[s.range]}</span>` : ''}</div>
      ${s.identity || s.tagline ? `<p>${s.identity || s.tagline}</p>` : ''}</div>`).join('')}</div>
    <div class="sl-check"><small>Test drive <em>${count}/${items.length}</em></small>${items.map((t, k) => `<label><input type="checkbox" data-chk="${c.id}" data-k="${k}"${done[k] ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>
    ${c.guide ? `<a class="sl-link" href="/guides/${c.id}/">${c.name} guide →</a>` : ""}
  </article>`;
}
function renderShortlist() {
  if (!sl) return;
  const sup = role() === 'support';
  const pool = CLASSES.filter((c) => c.specs.some((s) => s.support === sup));
  const full = state.picks.length >= MAX;
  sl.innerHTML = `<div class="sl-slots">${[0, 1, 2].map((n) => slotHTML(CLASSES.find((c) => c.id === state.picks[n]), n)).join('')}</div>
    <div class="sl-pick"><small>${sup ? 'Classes with a support style' : 'DPS classes'}<em>${full ? 'Shortlist full: remove one to swap' : `${state.picks.length} of ${MAX} picked`}</em></small>
    <div class="sl-grid">${pool.map((c) => { const on = state.picks.includes(c.id); return `<button type="button" data-pick="${c.id}" aria-pressed="${on}"${!on && full ? ' disabled' : ''} style="--accent:${c.accent}"><img src="${EMBLEM(c.id)}" alt=""><span>${c.name}</span></button>`; }).join('')}</div></div>`;
}
sl?.addEventListener('click', (e) => {
  const p = e.target.closest('[data-pick]'), d = e.target.closest('[data-drop]');
  const id = p?.dataset.pick || d?.dataset.drop;
  if (!id) return;
  if (state.picks.includes(id)) state.picks = state.picks.filter((x) => x !== id);
  else if (state.picks.length < MAX) state.picks.push(id);
  save(); renderShortlist();
});
sl?.addEventListener('change', (e) => {
  const c = e.target.closest('[data-chk]');
  if (!c) return;
  const arr = state.checks[c.dataset.chk] ||= [];
  arr[+c.dataset.k] = c.checked;
  save();
  const card = c.closest('.sl-card'), boxes = card.querySelectorAll('[data-chk]');
  card.querySelector('.sl-check em').textContent = `${[...boxes].filter((b) => b.checked).length}/${boxes.length}`;
});
// The DPS/Support toggle above also filters the class grid.
document.querySelector('[data-screen="class"] [data-role]')?.addEventListener('click', (e) => { if (e.target.closest('[data-role-pick]')) setTimeout(renderShortlist); });
renderShortlist();

// In-page jumps that shouldn't change the chapter hash.
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-scroll]');
  if (!a) return;
  e.preventDefault();
  document.getElementById(a.dataset.scroll)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

// Shared with the chapter one design mockups (ch1-designs.js).
export { LOCK, CAN, TRIAL, WARN, LIMITS, CLASSES, TYPE, RANGE, EMBLEM };
