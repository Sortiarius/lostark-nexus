// Adventurer's Codex (/codex): chapters, class tree and Content Guide. Gearing is in gearing.js.
const I = (n) => `https://cdn.ags.lol/icon/${n}.png`;
// In-game content icons (src/data/map-icons.json).
const M = (id) => `https://cdn.ags.lol/icon/minimap_symbol_${id}.png`;
const POSTER = (p) => `/media/showcase/${p}.webp`;
const CUT = (p) => `/images/ClassBackgrounds/${p}.webp`;

// Season 3.5 (KR) content, from Portia's patch briefings. See docs/new-player-guide-plan.md.
// Rewards are icon names, or [icon, label] to show a tooltip.
const R = {
  gold: ['money_16', 'Bound gold'], gear: ['use_6_127', 'Gear to hone'], fusion: ['use_12_86', 'Abidos fusion material'],
  recipe: ['all_quest_02_207', 'Engraving recipe'], gem: ['use_2_10', 'Gem'], destruction: ['shop_icon_3441', 'Destruction stones'],
  leap: ['use_10_98', 'Leapstones'], cube: ['shop_icon_6681', 'Ebony Cube ticket'], hourglass: ['tokenitem_23', "Haal's Hourglass"],
  shard: ['use_12_88', 'Shards'], tuning: ['use_13_252', 'Tuning stones'], accmana: ['use_12_89', 'Accessory mana'], armorcore: ['use_12_91', 'Armor mana core'],
  token: ['use_3_241', 'Event tokens'],
};
// Key art from Smilegate's update pages (roadmap tiles and raid banners), cropped into art/
const ART = (n) => `/images/codex/${n}.webp`;
const REQ = "Adventurer's Requests";
// [mode, difficulty, item level, min CP, gate 1 gold, gate 2 gold, gate 1 bound, gate 2 bound, gate 1 bonus loot, gate 2 bonus loot]
// From the official Part 2 end content table (cdn-lostark.game.onstove.com/uploadfiles/97f8fbe1de1f40a4ad8fd25d347c96f4.html)
const TABS = [
  { id: 'daily', label: 'Daily', map: '1_38', title: 'Daily content', hint: 'Resets every day at 06:00 (KR)', groups: [
    { title: 'Every character', hint: 'Your main daily from 1700', items: [
      { name: REQ, type: 'Five kinds of request', art: ART('companions'), map: '1_52', reset: 'Daily', scope: 'Character', party: 'You + companions',
        unlock: '1700 + Part 2 intro quest', cpScaled: true, meter: [7, 2], paid: 2, paidLabel: 'with blessings', rerolls: '5 + 3 per bonus, shared by roster', instant: 'Dispatch after 5 hand clears per roster',
        rewards: [R.gear, R.tuning, R.recipe, R.gem, R.gold, R.destruction],
        text: 'Every day each character gets six requests to choose from and can complete five. Each request is offered by a companion and is one of the five kinds listed beside this card. Chaos Rift, Guardian Raids, Ebony Cube and Haal\'s Hourglass are no longer separate dailies: you play them through requests.',
        subs: [
          { name: 'Quest', icon: M('1_53'), party: 'Solo', spend: 'When you finish it',
            text: 'A short story quest for the companion who offers it. Only Epic and Legendary companions offer these.',
            warn: 'Logging out before you finish drops the quest.' },
          { name: 'Chaos Rift', icon: M('1_38'), party: 'You + up to 3 companions', spend: 'When you enter',
            text: 'Clear a rift full of monsters. It used to be its own daily and is now only offered as a request.',
            note: 'Azena\'s Blessing adds one extra Chaos Rift a day on each character.' },
          { name: 'Guardian Subjugation', icon: M('5'), party: 'You + 3 companions', spend: 'When you enter',
            text: 'Hunt down a guardian. This replaces the old daily Guardian Raids.' },
          { name: 'Ebony Cube', icon: M('1_309'), party: 'You + 3 companions', spend: 'When you enter',
            text: 'Fight through the Cube\'s rooms for its chests. It\'s now only offered as a request.' },
          { name: 'Haal\'s Hourglass', icon: M('1_311'), party: 'You + 3 companions', spend: 'When you enter',
            text: 'Clear Haal\'s Hourglass for its rewards. It\'s now only offered as a request.' },
        ],
        tips: ['Do the day\'s first five clears on a spare alt and pick requests by <b>companion</b>, for reputation. Ignore the rewards.', 'On your mains, pick requests by <b>reward</b>. Reroll for a better one if you have rerolls left.', 'Once the roster has cleared five by hand, dispatch the Adventurer\'s Union to finish the rest for gold, or play them out.'],
        picks: { yes: [R.gear, R.tuning, R.recipe], no: [R.gold] },
        warn: 'Combat requests use up a run when you <b>enter</b>, even if you leave or fail.',
        note: 'Missed a day? Each unused run banks 0.5 rest bonus, up to 10. Spending one adds a separate bonus reward to a request.' },
    ] },
    { title: 'Once per roster', hint: 'Do these on any one character', items: [
      { name: 'Reputations', type: 'Recruiting companions', art: ART('requests-ui'), map: '1_54', reset: 'Daily', scope: 'Roster', party: '—', count: [0, 5],
        rewards: [],
        text: 'Every request is offered by a companion. Clearing it raises your reputation with them, and you recruit them once you reach their threshold. Your roster gains reputation from 5 clears a day.',
        facts: [['Legendary', '150 reputation'], ['Epic', '100 reputation'], ['Rare', '50 reputation'], ['Shared', 'Same companions on every character']],
        tips: ['A reroll shows new companions on every character, but changes rewards only on the one that rerolled.', 'If the same companion comes up again after a reroll, clear it again: it counts each time.', 'Open your free Legendary Companion Selection Chest right away.'] },
      { name: 'Expeditions', type: 'Idle + dispatch', art: ART('expedition-ui'), map: '1_54', reset: 'Daily', scope: 'Roster', party: 'Companions only', count: [0, 5],
        rewards: [],
        text: 'Your companions fight and explore on their own, even while you\'re offline, and earn the materials that grow them. Dispatch is the daily part: five areas, one map each a day.',
        tips: ['Collect subjugation and exploration rewards when you log in: they stop piling up once they hit the cap.', 'Send a dispatch to all five areas.', 'Once a stage is cleared and your team is strong enough, use quick dispatch to skip the fight.'] },
      { name: 'Adventure Island', type: 'Scheduled island', art: ART('adventure-island'), map: '1_34', reset: 'Daily', scope: 'Roster', party: 'Open world', count: [0, 1], cpScaled: true, rewards: [R.gold, R.token],
        text: 'One adventure island a day, opening every 30 minutes from 06:30 to 05:30. Join it from the Scheduled Content tab (Alt + Z). Your best character\'s Combat Power sets the reward.',
        facts: [['Islands', '4 in rotation'], ['Reward', 'Once per roster a day']] },
    ] },
  ] },
  { id: 'weekly', label: 'Weekly', map: '1_568', title: 'Weekly content', hint: 'Resets Wednesday at 06:00 (KR)', groups: [
    { title: 'Every character', hint: 'Resets Wednesday 06:00 (KR)', items: [
      { name: 'Guardian Frontier', type: 'Weekly guardian', art: ART('guardian-frontier'), map: '5', reset: 'Weekly', scope: 'Character', party: 'You + 3 companions',
        unlock: '1700 + Part 2 intro quest', count: [0, 1], rewards: [R.gem],
        text: 'Race the clock against a guardian with three companions. Each season has six guardians (three per half) with 15 stages each, and every week your best guardian earns a record reward.',
        facts: [['Fast clear', 'Unlocks the next stage'], ['Perfect clear', 'Skips a stage'], ['Stage 4+', 'Costs silver'], ['Reward', 'By mail at reset']],
        tips: ['Bring two legendary companions. One isn\'t enough to clear reliably.', 'Check the week\'s boss and environment tasks before picking a guardian.', 'Unlocked stages stay unlocked, but you need a new clear each week for the reward.'] },
      { name: 'Paradise (Hell)', type: 'Weekly dungeon', art: POSTER('aeromancer/wind-fury'), map: '1_568', reset: 'Weekly', scope: 'Character', party: 'Solo', count: [0, 5], cpScaled: true, unlock: '1700',
        rewards: [R.fusion, R.accmana, R.armorcore, R.gold],
        text: 'Floors you climb solo. Celestial has five entries a week, and Hell rewards depend on your Combat Power when you open the box.',
        warn: 'Gems only count towards Combat Power while they\'re slotted into skills. Swap to a Paradise skill set without your gems and the week\'s Hell rewards drop. Slot them into that set once and keep them there.',
        picks: { yes: [R.fusion, R.accmana, R.armorcore, R.gold], no: [R.recipe, R.gem] } },
      { name: 'Golden Compass', type: 'Weekly reward', art: ART('golden-compass'), map: '1_311', reset: 'Weekly', scope: 'Character', party: '—', cpScaled: true, rewards: [R.gear, R.fusion, R.gold],
        text: 'Playing normally completes Compass missions and earns XP. Every 100 XP adds a reward slot that opens next Wednesday, and you pick one reward. There\'s a character track and a roster track.',
        facts: [['Character', '600 XP · 6 slots'], ['Roster', '400 XP · 4 slots'], ['Claim', 'Within a week, or it\'s gone']],
        note: 'Reward amounts use the gear you last wore before reset. Log off in your best gear on Tuesday night.' },
    ] },
    { title: 'Once per roster', hint: 'Do these on any one character', items: [
      { name: 'World Boss', type: 'Cross-server boss', art: ART('world-boss'), map: '40', reset: 'Tue, Fri, Sun', scope: 'Roster', party: 'Up to 40 players', count: [0, 1], cpScaled: true,
        unlock: '1700 + Sacria main quest', rewards: [R.gold, R.gear],
        text: 'Aeon, a giant boss fought across many battlefields at once, matched across servers, with one shared health bar. It appears every hour from 11:00 to 02:00 on Tuesdays, Fridays and Sundays.',
        tips: ['Go on your strongest character: rewards follow its Combat Power.', 'Entering the battlefield uses the week\'s entry, even if you leave.', 'Join with your guild through Guild Call to fight in the same battlefield.'] },
    ] },
  ] },
  { id: 'raids', label: 'Raids', map: '1_577', title: 'Raids', hint: 'Weekly · gold from 2 raids per character', wide: true, groups: [
    { title: 'End content', hint: 'Companion mode or party mode', items: [
      { name: 'Horizon Cathedral', type: 'Abyssal Dungeon', art: ART('cathedral'), map: '1_209', reset: 'Weekly', scope: 'Character', party: 'Companions or 4 players', rewards: [R.gold, R.gear, R.accmana],
        text: 'Drops both tier 4 gear and accessories. The easiest of the three to enter, from 1700 and 1,000 Combat Power.',
        diffs: [
          ['Companion', 'Normal', 1700, 1000, 13500, 16500, 13500, 16500, 4320, 5280],
          ['Companion', 'Hard', 1715, 2350, 16000, 24000, 16000, 24000, 5120, 7680],
          ['Companion', 'Master', 1740, 3900, 20000, 30000, 20000, 30000, 6400, 9600],
          ['Party', 'Hard', 1715, 2350, 16000, 24000, 16000, 24000, 5120, 7680],
          ['Party', 'Master', 1740, 3900, 20000, 30000, 20000, 30000, 6400, 9600],
        ] },
      { name: 'Witch of Agony, Serca', type: 'Shadow Raid', art: ART('serca'), map: '1_577', reset: 'Weekly', scope: 'Character', party: 'Companions or 8 players', done: true, rewards: [R.gold, R.accmana],
        text: 'Drops tier 4 accessories. Run it early in the week so your item level rises before your requests roll their gear.',
        diffs: [
          ['Companion', 'Normal', 1700, 1250, 13500, 16500, 13500, 16500, 4320, 5280],
          ['Companion', 'Hard', 1715, 2650, 16500, 25500, 16500, 25500, 5280, 8160],
          ['Companion', 'Master', 1740, 4400, 20000, 30000, 20000, 30000, 6400, 9600],
          ['Party', 'Hard', 1715, 2650, 16500, 25500, 12375, 19125, 5280, 8160],
          ['Party', 'Master', 1740, 4400, 20000, 30000, 10000, 15000, 6400, 9600],
          ['Party', 'Nightmare', 1765, 6900, 25600, 38400, 6400, 9600, 8190, 12290],
        ] },
      { name: 'Belgardin, Arbiter of Death', type: 'Shadow Raid', art: ART('belgardin'), map: '1_577', reset: 'Weekly', scope: 'Character', party: 'Companions or 8 players', rewards: [R.gold, R.gear, R.fusion],
        text: 'Drops tier 4 gear, which can drop at a higher grade and skip honing steps. The hardest of the three: it starts at 1715.',
        diffs: [
          ['Companion', 'Normal', 1715, 2000, 16000, 24000, 16000, 24000, 5120, 7680],
          ['Companion', 'Hard', 1740, 3400, 20000, 30000, 20000, 30000, 6400, 9600],
          ['Companion', 'Master', 1765, 5700, 24800, 37200, 24800, 37200, 7940, 11900],
          ['Party', 'Hard', 1740, 3400, 20000, 30000, 10000, 15000, 6400, 9600],
          ['Party', 'Master', 1765, 5700, 24800, 37200, 6200, 9300, 7940, 11900],
          ['Party', 'Nightmare', 1790, 8800, 30000, 45000, 0, 0, 9600, 14400],
        ] },
    ] },
  ] },
  { id: 'event', label: 'Event', map: '6', title: 'Seasons & events', hint: 'Limited time', groups: [
    { title: 'Events', hint: 'Limited time', items: [
      { name: 'Peyto Snowflake Festival', type: 'Event', art: ART('snowflake-festival'), map: '96', reset: 'Daily', scope: 'Roster', party: 'Solo', count: [0, 3], rewards: [R.token],
        text: 'Three daily quests per roster for snowflake tokens. Trade them in the Integrated Shop for companion armory stones.' },
    ] },
    { title: 'Seasonal', hint: 'Runs all season', items: [
      { name: 'Toypia', type: 'Minigame park', art: ART('toypia'), map: '96', reset: 'Two-week rankings', scope: 'Roster', party: 'Solo', rewards: [],
        text: 'A theme park full of minigames, reached by elevator from Peyto, Fermata or Festia. You play with star candy and climb a two-week ranking.',
        kinds: [['Toype game', 'Guess what Toype does next, for up to 15 rounds. Finish all 15 to win the server-wide candy jar.'], ['Survival Chess', 'Keep your piece alive on a shrinking board for up to 5 rounds.'], ['Tikatuka', 'The dice game, against NPCs.'], ['Rosalyn\'s Stage', 'Guess the cast and backdrop, drawn every two weeks.']],
        facts: [['Free candy', '2 top-ups a week under 1,000'], ['Chests', '5 per roster a week']] },
      { name: 'Peyto Members', type: 'Season pass', art: ART('peyto-members-ui'), map: '96', reset: 'Until 2027-03-24', scope: 'Roster', party: '—', rewards: [],
        text: 'A season pass. Adventure Islands, events and Toypia earn Peyto coins, spent in its shop and auction, and points, which raise your tier for an end-of-season reward.' },
    ] },
  ] },
];
// Request kinds share their parent's reset and scope
for (const x of TABS[0].groups[0].items[0].subs) Object.assign(x, { type: REQ, parent: REQ, reset: 'Daily (shares the 5 runs)', scope: 'Character', rewards: [], sub: true });

const CHECK = '<span class="check"><svg viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5"/></svg></span>';
const STAR = (on) => `<svg class="${on ? 'on' : ''}" viewBox="0 0 24 24"><path d="M12 2l2.6 7.4H22l-6 4.6 2.3 7.6L12 17l-6.3 4.6L8 14 2 9.4h7.4z"/></svg>`;

const picker = document.querySelector('[data-picker]');
const glide = document.querySelector('[data-glide]');
const view = document.querySelector('.cg-main > [data-view]');
const detail = document.querySelector('[data-detail]');
let tab = TABS[0];
let selected = null;

const all = (t) => t.groups.flatMap((g) => g.items);
const find = (name) => all(tab).flatMap((x) => [x, ...(x.subs || [])]).find((x) => x.name === name);
const fmt = (n) => n.toLocaleString('en-US');

const rIcon = (r) => (Array.isArray(r) ? r[0] : r);
const rName = (r) => (Array.isArray(r) ? r[1] : '');

function cardHTML(x, i) {
  const art = x.cut
    ? `<span class="paint" style="--tint:${x.tint}"></span><img class="cutout" src="${CUT(x.cut)}" alt="" loading="lazy">`
    : `<img src="${x.art}" alt="" loading="lazy">`;
  const free = x.meter ? x.meter[0] - (x.paid || 0) : 0;
  const meter = x.meter ? `<span class="meter">${Array.from({ length: x.meter[0] }, (_, p) => `<i style="--p:${p}" class="${p < x.meter[1] ? 'on' : p >= free ? 'paid' : ''}"></i>`).join('')}</span>` : '';
  const stars = x.stars ? `<span class="stars">${Array.from({ length: x.stars[0] }, (_, s) => STAR(s < x.stars[1])).join('')}</span>` : '';
  const count = x.count ? `<em>(${x.count[0] ? `<b>${x.count[0]}</b>` : 0}/${x.count[1]})</em>` : '';
  const badges = `<span class="badges"><span class="badge ${x.scope === 'Roster' ? 'roster' : ''}">${x.scope}</span>${x.cpScaled ? '<span class="badge cp" title="Rewards follow your live Combat Power">CP</span>' : ''}${x.verify ? '<span class="badge verify">To verify</span>' : ''}</span>`;
  const raid = x.diffs ? `<span class="raid-meta"><span>${fmt(Math.min(...x.diffs.map((r) => r[3])))}+ CP</span><span>Up to ${fmt(Math.max(...x.diffs.map((r) => r[4] + r[5])))} gold</span></span>` : '';
  return `<button type="button" class="card ${x.done ? 'done' : ''}" style="--i:${i}" data-card="${x.name}">
    <span class="card-art">${art}${badges}${CHECK}${meter}${stars}${raid}</span>
    <span class="card-text"><span class="card-icon"><img class="ic" src="${M(x.map)}" alt=""></span><span class="card-name"><span>${x.name}</span>${count}</span><span class="card-sub">${x.type}</span></span></button>`;
}

// The request card, with its five kinds branching off it
function familyHTML(x, i) {
  return `<div class="family">${cardHTML(x, i)}<div class="subs" style="--i:${i}"><small>${x.subs.length} kinds of request · each one uses a daily run</small>${x.subs.map((s, k) => `<button type="button" class="sub" style="--k:${k}" data-card="${s.name}"><img src="${s.icon}" alt=""><span><b>${s.name}</b>${s.party}</span></button>`).join('')}</div></div>`;
}

function diffsHTML(d) {
  const rows = (mode) => d.filter((r) => r[0] === mode).map(([, diff, il, cp, g1, g2, b1, b2, m1, m2]) => {
    const g = g1 + g2, b = b1 + b2;
    return `<tr><td>${diff}</td><td>${il}</td><td>${fmt(cp)}</td><td><b>${fmt(g)}</b><small>${b === g ? 'All bound' : b ? `${fmt(b)} bound` : 'All tradable'}</small></td><td>${fmt(m1 + m2)}</td></tr>`;
  }).join('');
  return `<div class="diffs"><small>Difficulties</small><table><thead><tr><th></th><th>Item level</th><th>Min CP</th><th>Gold</th><th>Bonus loot</th></tr></thead>${['Companion', 'Party'].filter((m) => d.some((r) => r[0] === m)).map((m) => `<tbody><tr class="mode"><th colspan="5">${m} mode</th></tr>${rows(m)}</tbody>`).join('')}</table>
    <p>Gold is for both gates. Bound gold can't be traded. Bonus loot is the gold cost of the extra chest on both gates.</p></div>`;
}

function renderPicker() {
  picker.querySelectorAll('button').forEach((b) => b.remove());
  for (const t of TABS) {
    const items = all(t);
    const done = items.filter((x) => x.done).length;
    const b = document.createElement('button');
    b.type = 'button'; b.role = 'tab'; b.dataset.tab = t.id;
    b.setAttribute('aria-selected', String(t === tab));
    b.innerHTML = `<img class="tab-icon" src="${M(t.map)}" alt="">${t.label}<small class="${done === items.length ? 'all' : ''}">${done}/${items.length}</small>`;
    picker.append(b);
  }
  moveGlide();
}
function moveGlide() {
  const b = picker.querySelector('[aria-selected="true"]');
  if (!b) return; // the screen can open before the tabs are built
  glide.style.width = b.offsetWidth + 'px';
  glide.style.transform = `translateX(${b.offsetLeft}px)`;
}

function render() {
  let i = 0;
  const strip = tab.strip ? `<ol class="cg-strip" aria-label="Suggested order">${tab.strip.map(([b, s], k) => `<li data-n="${k + 1}" style="--i:${k}"><b>${b}</b>${s}</li>`).join('')}</ol>` : '';
  view.innerHTML = `<div class="cg-view">${strip}${tab.groups.map((g) => `<div class="cg-group"><h3>${g.title}<small>${g.hint}</small></h3>
    <div class="cards ${tab.wide ? 'wide' : ''}">${g.items.map((x) => (x.subs ? familyHTML : cardHTML)(x, i++)).join('')}</div></div>`).join('')}</div>`;
  select(find(selected?.name) ?? all(tab)[0]);
}

function select(x, quiet) {
  selected = x;
  view.querySelectorAll('[data-card]').forEach((c) => { c.classList.toggle('sel', c.dataset.card === x.name); c.classList.toggle('kin', c.dataset.card === x.parent || (!!x.subs && c.classList.contains('sub'))); });
  const list = (rs) => `<ul>${rs.map((r) => `<li><img src="${I(rIcon(r))}" alt="">${rName(r)}</li>`).join('')}</ul>`;
  detail.innerHTML = `<div style="${quiet ? 'animation:none' : ''}">
    <div class="d-head"><span class="d-icon"><img src="${x.icon || M(x.map)}" alt=""></span><div><small>${x.type}</small><h4>${x.name}</h4></div></div>
    ${x.verify ? '<div class="callout note"><small>To verify</small>Not confirmed for Season 3.5 yet.</div>' : ''}
    <p>${x.text}</p>
    ${x.warn ? `<div class="callout"><small>Don't lose a week</small>${x.warn}</div>` : ''}
    <div class="facts">
      <div>Resets<b>${x.reset}</b></div>
      <div>Who<b>${x.scope === 'Roster' ? 'Once per roster' : 'Each character'}</b></div>
      ${x.party !== '—' ? `<div>Party<b>${x.party}</b></div>` : ''}
      ${x.spend ? `<div>Uses a run<b>${x.spend}</b></div>` : ''}
      ${x.unlock ? `<div>Unlocks<b>${x.unlock}</b></div>` : ''}
      ${x.meter ? `<div>Runs<b>${x.meter[0] - (x.paid || 0)} a day${x.paid ? ` (+${x.paid} ${x.paidLabel || 'paid'})` : ''}</b></div>` : ''}
      ${x.rerolls ? `<div>Rerolls<b>${x.rerolls}</b></div>` : ''}
      ${x.instant ? `<div>Instant complete<b>${x.instant}</b></div>` : ''}
      ${x.cpScaled ? '<div class="ok">Rewards<b>Follow your Combat Power</b></div>' : ''}
      ${x.gold ? '<div>Gold<b>Yes</b></div>' : ''}
      ${(x.facts || []).map(([k, v]) => `<div>${k}<b>${v}</b></div>`).join('')}
    </div>
    ${x.diffs ? diffsHTML(x.diffs) : ''}
    ${x.subs ? `<div class="kinds"><small>Five kinds of request</small>${x.subs.map((s) => `<button type="button" data-goto="${s.name}"><b>${s.name}</b>${s.text}</button>`).join('')}</div>` : ''}
    ${x.kinds ? `<div class="kinds"><small>${x.kinds.length === 5 ? 'Five kinds of request' : 'What you can play'}</small>${x.kinds.map(([k, d]) => `<div><b>${k}</b>${d}</div>`).join('')}</div>` : ''}
    ${x.tips ? `<ol class="steps"><small>How to approach it</small>${x.tips.map((t) => `<li>${t}</li>`).join('')}</ol>` : ''}
    ${x.picks ? `<div class="picks"><div class="yes"><small>Pick these</small>${list(x.picks.yes)}</div><div class="no"><small>Skip these</small>${list(x.picks.no)}</div></div>`
      : x.rewards.length ? `<div class="rewards"><small>Rewards</small><div>${x.rewards.map((r, k) => `<img style="--i:${k}" src="${I(rIcon(r))}" alt="${rName(r)}" title="${rName(r)}">`).join('')}</div></div>` : ''}
    ${x.note ? `<div class="callout note"><small>Good to know</small>${x.note}</div>` : ''}
    <div class="d-actions">${x.sub ? `<button type="button" class="btn" data-goto="${x.parent}">← All request kinds</button>` : `<button type="button" class="btn" aria-pressed="${!!x.done}" data-done>${x.done ? '✓ Done' : 'Mark as done'}</button>`}<a href="#">Read the guide →</a></div></div>`;
}

picker.addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (!b || b.dataset.tab === tab.id) return;
  tab = TABS.find((t) => t.id === b.dataset.tab);
  selected = null;
  picker.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  moveGlide();
  render();
});
view.addEventListener('click', (e) => { const c = e.target.closest('[data-card]'); if (c) select(find(c.dataset.card)); });
window.contentEntryIcon = (name) => { for (const t of TABS) for (const x of all(t)) for (const y of [x, ...(x.subs || [])]) if (y.name === name) return y.icon || M(y.map); return ''; };
// Other chapters link straight to an entry: switch to its tab, open the chapter, select it.
window.openContentEntry = (name) => {
  const t = TABS.find((x) => all(x).some((y) => y.name === name || (y.subs || []).some((s) => s.name === name)));
  if (!t) return;
  if (t.id !== tab.id) picker.querySelector(`[data-tab="${t.id}"]`)?.click();
  location.hash = '#content';
  const x = find(name);
  if (x) select(x);
  setTimeout(() => view.querySelector(`[data-card="${CSS.escape(name)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 500);
};

detail.addEventListener('click', (e) => {
  const go = e.target.closest('[data-goto]');
  if (go) return select(find(go.dataset.goto));
  if (!e.target.closest('[data-done]')) return;
  const x = selected;
  x.done = !x.done;
  if (x.count) x.count[0] = x.done ? x.count[1] : 0;
  if (x.stars && !x.done) x.stars[1] = 0;
  const card = view.querySelector(`[data-card="${CSS.escape(x.name)}"]`);
  const fresh = Object.assign(document.createElement('div'), { innerHTML: cardHTML({ ...x, done: false }, 0) }).firstElementChild;
  fresh.style.animation = 'none';
  card.replaceWith(fresh);
  requestAnimationFrame(() => requestAnimationFrame(() => fresh.classList.toggle('done', x.done)));
  select(x, true);
  renderPicker();
});


// ─── Class selection (shared by the variants): data, hover paths, role toggle, examples ───
const EXAMPLES = [{"id": "slayer", "name": "Slayer", "group": "Warriors", "art": "/images/ClassBackgrounds/Warrior/BG_Slayer.webp", "emblem": "/images/showcase/emblems/slayer.webp", "accent": "#ef3b4c", "specs": [{"id": "predator", "label": "Predator", "tagline": "Constant uptime damage.", "support": false, "order": 1, "icon": "/images/passive/ark_passive_bkf_2.png", "builds": [{"label": "231 Brutal Spam", "skill": "Brutal Impact", "icon": "https://cdn.ags.lol/icon/bk_skill_01_31.png", "cores": [{"name": "Unpredictable", "cat": "Order_Sun"}, {"name": "Spiral Tempest", "cat": "Order_Moon"}, {"name": "Swift Execution", "cat": "Order_Star"}], "summary": "Fill six skill slots with Brutal Impact and spin to reset it. Unpredictable, Spiral Tempest and Swift Execution."}, {"label": "333 Hurricane Sword", "skill": "Hurricane Sword", "icon": "https://cdn.ags.lol/icon/bk_skill_01_3.png", "cores": [{"name": "Tornado", "cat": "Order_Sun"}, {"name": "Spiral Tempest", "cat": "Order_Moon"}, {"name": "Wind of Destruction", "cat": "Order_Star"}], "summary": "Use your skills as they come up, with Hurricane Sword as your top damage. Tornado, Spiral Tempest and Wind of Destruction."}], "ap": [[{"name": "Endless Fury", "lv": "1/1", "icon": "/images/passive/ark_passive_01_54.webp"}], [{"name": "Predator", "lv": "3/3", "icon": "/images/passive/ark_passive_bkf_2.png"}], [{"name": "Wrath", "lv": "3/3", "icon": "/images/passive/ark_passive_01_1.png"}], [{"name": "Intensifying Fury", "lv": "3/3", "icon": "/images/passive/ark_passive_bkf_5.png"}, {"name": "Reckless Attack", "lv": "2/5", "icon": "/images/passive/ark_passive_bkf_6.png"}]]}, {"id": "punisher", "label": "Punisher", "tagline": "High burst damage.", "support": false, "order": 2, "icon": "/images/passive/ark_passive_bkf_1.png", "builds": [{"label": "333 Rage Explosion", "skill": "Bloodlust", "icon": "https://cdn.ags.lol/icon/bk_skill_01_11.png", "cores": [{"name": "Rage Explosion", "cat": "Order_Sun"}, {"name": "Converging Power", "cat": "Order_Moon"}, {"name": "Deliberate Smite", "cat": "Order_Star"}], "summary": "Dump your whole Fury Meter into Brutal Impact, then build it again. Rage Explosion, Converging Power and Deliberate Smite."}, {"label": "111 Guillotine Reset", "skill": "Guillotine", "icon": "https://cdn.ags.lol/icon/bk_skill_01_30.png", "cores": [{"name": "Scaffold", "cat": "Order_Sun"}, {"name": "Blade of Judgment", "cat": "Order_Moon"}, {"name": "Execution", "cat": "Order_Star"}], "summary": "Weave Guillotine between Brutal Impact and Volcanic Eruption. Scaffold, Blade of Judgment and Execution."}], "ap": [[{"name": "Unwavering Strength", "lv": "1/1", "icon": "/images/passive/ark_passive_01_14.png"}], [{"name": "Enhanced Skill", "lv": "3/3", "icon": "/images/passive/ark_passive_01_3.png"}], [{"name": "Quench Thirst", "lv": "1/5", "icon": "/images/passive/ark_passive_01_34.png"}, {"name": "Punisher", "lv": "3/3", "icon": "/images/passive/ark_passive_bkf_1.png"}], [{"name": "Crushing Fear", "lv": "1/5", "icon": "/images/passive/ark_passive_bkf_3.png"}, {"name": "Unstoppable Fury", "lv": "3/3", "icon": "/images/passive/ark_passive_bkf_4.png"}]]}]}, {"id": "sorceress", "name": "Sorceress", "group": "Mages", "art": "/images/ClassBackgrounds/Mage/BG_Sorceress.webp", "emblem": "/images/showcase/emblems/sorceress.webp", "accent": "#3f8cff", "specs": [{"id": "igniter", "label": "Igniter", "tagline": "Fills the Arcane gauge, then resets and unloads the biggest spells in the book.", "support": false, "order": 1, "icon": "/images/passive/ark_passive_scs_1.png", "builds": [{"label": "Triple Doomsday", "skill": "Doomsday", "icon": "https://cdn.ags.lol/icon/scs_skill_01_6.png", "cores": [{"name": "Beginning of the End", "cat": "Order_Sun"}, {"name": "Repeated Apocalypse", "cat": "Order_Moon"}, {"name": "Apocalyptic Poem", "cat": "Order_Star"}], "summary": "Three Doomsday casts per Arcane Rupture. Beginning of the End, Repeated Apocalypse and Apocalyptic Poem."}, {"label": "Swiftniter", "skill": "Doomsday", "icon": "https://cdn.ags.lol/icon/scs_skill_01_6.png", "cores": [{"name": "Incomplete Combustion", "cat": "Order_Sun"}, {"name": "Burn Acceleration", "cat": "Order_Moon"}, {"name": "Triple Wave", "cat": "Order_Star"}], "summary": "Swiftness-based Igniter with Incomplete Combustion, Burn Acceleration and Triple Wave. Moon core is the priority."}], "ap": [[{"name": "Igniter", "lv": "3/3", "icon": "/images/passive/ark_passive_scs_1.png"}], [{"name": "Igniter's Ember", "lv": "3/3", "icon": "/images/passive/ark_passive_scs_3.png"}], [{"name": "Ignite", "lv": "3/3", "icon": "/images/passive/ark_passive_scs_5.png"}, {"name": "Firepower Charge", "lv": "1/5", "icon": "/images/passive/ark_passive_01_22.png"}], [{"name": "Magick Cycle", "lv": "3/3", "icon": "/images/passive/ark_passive_scs_8.png"}, {"name": "Blink Explosion", "lv": "1/5", "icon": "/images/passive/ark_passive_01_42.png"}]]}, {"id": "reflux", "label": "Reflux", "tagline": "Skips the burst for shorter cooldowns and nonstop casting.", "support": false, "order": 2, "icon": "/images/passive/ark_passive_scs_2.png", "builds": [{"label": "Insta ED", "skill": "Energy Discharge", "icon": "https://cdn.ags.lol/icon/scs_skill_01_15.png", "cores": [{"name": "Bias", "cat": "Order_Sun"}, {"name": "Exchange", "cat": "Order_Moon"}, {"name": "Null Element", "cat": "Order_Star"}], "summary": "Energy Discharge keeps the party's damage up. Bias, Exchange and Null Element."}, {"label": "Palpatine", "skill": "Lightning Bolt", "icon": "https://cdn.ags.lol/icon/scs_skill_01_13.png", "cores": [{"name": "Condense", "cat": "Order_Sun"}, {"name": "Vortex", "cat": "Order_Moon"}, {"name": "Lightning Torrent", "cat": "Order_Star"}], "summary": "Lightning Bolt builds with Condense, Vortex and Lightning Torrent. Playable at full legendaries (14p)."}], "ap": [[{"name": "Reflux", "lv": "3/3", "icon": "/images/passive/ark_passive_scs_2.png"}], [{"name": "Reflux Energy", "lv": "3/3", "icon": "/images/passive/ark_passive_scs_4.png"}], [{"name": "Reflux Enhancement", "lv": "3/3", "icon": "/images/passive/ark_passive_01_3.png"}], [{"name": "Magick Charge", "lv": "3/3", "icon": "/images/passive/ark_passive_scs_6.png"}, {"name": "Concentrated Magick", "lv": "2/5", "icon": "/images/passive/ark_passive_scs_7.png"}]]}]}, {"id": "summoner", "name": "Summoner", "group": "Mages", "art": "/images/ClassBackgrounds/Mage/BG_Summoner.webp", "emblem": "/images/showcase/emblems/summoner.webp", "accent": "#a58bf2", "specs": [{"id": "master-summoner", "label": "Master Summoner", "tagline": "Focuses on identity generation and big bursts by utilizing its ancient summons class identity.", "support": false, "order": 1, "icon": "/images/passive/ark_passive_sm_2.png", "builds": [{"label": "Ancient Legacy", "skill": "Ancient Spear", "icon": "https://cdn.ags.lol/icon/sm_skill_01_20.png", "cores": [{"name": "Ancient Legacy", "cat": "Order_Sun"}, {"name": "Osh's Support", "cat": "Order_Moon"}, {"name": "Power of Creation", "cat": "Order_Star"}], "summary": "Ancient Spear becomes most of your damage and your main gauge outlet. Ancient Legacy, Osh's Support and Power of Creation."}, {"label": "Power Circulation", "skill": "Akir", "icon": "https://cdn.ags.lol/icon/sm_skill_01_35.png", "cores": [{"name": "Power Circulation", "cat": "Order_Sun"}, {"name": "Elemental Ring", "cat": "Order_Moon"}, {"name": "Elemental Guide", "cat": "Order_Star"}], "summary": "Cycle through all five Ancient Skills, each one buffed by the last. Power Circulation, Elemental Ring and Elemental Guide."}, {"label": "Inherited Power", "skill": "Phoenix", "icon": "https://cdn.ags.lol/icon/sm_skill_01_22.png", "cores": [{"name": "Inherited Power", "cat": "Order_Sun"}, {"name": "Concentration of Power", "cat": "Order_Moon"}, {"name": "Balance of Power", "cat": "Order_Star"}], "summary": "Your Moon and Star cores decide which Ancient Skill you focus on. Inherited Power, Concentration of Power and Balance of Power."}], "ap": [[{"name": "Master Summoner", "lv": "1/1", "icon": "/images/passive/ark_passive_sm_2.png"}], [{"name": "Mind Concentration", "lv": "3/3", "icon": "/images/passive/ark_passive_sm_4.png"}], [{"name": "Ancient Wind", "lv": "2/5", "icon": "/images/passive/ark_passive_01_3.png"}], [{"name": "Ancient Blessing", "lv": "3/3", "icon": "/images/passive/ark_passive_sm_8.png"}]]}, {"id": "communication-overflow", "label": "Communication Overflow", "tagline": "Focuses on pets as the main damage source, buffing them up with Akir for strong sustained DPS.", "support": false, "order": 2, "icon": "/images/passive/ark_passive_sm_1.png", "builds": [{"label": "Elemental Entwinement", "skill": "Winged Spirit", "icon": "https://cdn.ags.lol/icon/sm_skill_01_16.png", "cores": [{"name": "Elemental Entwinement", "cat": "Order_Sun"}, {"name": "Amplified Entwinement", "cat": "Order_Moon"}, {"name": "Amplified Resonance", "cat": "Order_Star"}], "summary": "The most consistent Communication Overflow setup. Elemental Entwinement, Amplified Entwinement and Amplified Resonance."}, {"label": "Basic Training", "skill": "Maririn", "icon": "https://cdn.ags.lol/icon/sm_skill_01_39.png", "cores": [{"name": "Basic Training", "cat": "Order_Sun"}, {"name": "Ever-Changing Gale", "cat": "Order_Moon"}, {"name": "Tactical Command", "cat": "Order_Star"}], "summary": "The pick if you don't want or can't run Elemental Entwinement. Basic Training, Ever-Changing Gale and Tactical Command."}, {"label": "Enhanced Burst", "skill": "Akir Burst", "icon": "https://cdn.ags.lol/icon/sm_skill_01_35.png", "cores": [{"name": "Enhanced Burst", "cat": "Order_Sun"}, {"name": "Burst Focus", "cat": "Order_Moon"}, {"name": "Command Awakening", "cat": "Order_Star"}], "summary": "Similar in power to the other setups, but with a very awkward playstyle. Enhanced Burst, Burst Focus and Command Awakening."}], "ap": [[{"name": "Communication Overflow", "lv": "3/3", "icon": "/images/passive/ark_passive_sm_1.png"}], [{"name": "Cleverness", "lv": "3/3", "icon": "/images/passive/ark_passive_sm_3.png"}], [{"name": "Communication Enhancement", "lv": "X/5", "icon": "/images/passive/ark_passive_01_6.png"}, {"name": "Elemental's Harmony", "lv": "3/3", "icon": "/images/passive/ark_passive_sm_5.png"}], [{"name": "Total Command", "lv": "X/5", "icon": "/images/passive/ark_passive_01_29.png"}, {"name": "Elemental Burst", "lv": "3/3", "icon": "/images/passive/ark_passive_sm_7.png"}]]}]}, {"id": "aeromancer", "name": "Aeromancer", "group": "Specialists", "art": "/images/ClassBackgrounds/Specialist/BG_Aeromancer.webp", "emblem": "/images/showcase/emblems/aeromancer.webp", "accent": "#ff8fb8", "specs": [{"id": "wind-fury", "label": "Wind Fury", "tagline": "Focuses on Umbrella Skills alternating between Builder and Spender Skills.", "support": false, "order": 1, "icon": "/images/passive/ark_passive_wa_1.png", "builds": [{"label": "221 Current Control", "skill": "Space Cleave", "icon": "https://cdn.ags.lol/icon/ark_passive_wa_4.png", "cores": [{"name": "Current Control", "cat": "Order_Sun"}, {"name": "Upward Current", "cat": "Order_Moon"}, {"name": "Driving Hit", "cat": "Order_Star"}], "summary": "Keep your shield up for bonus damage and mana regeneration. Current Control, Upward Current and Driving Hit."}, {"label": "111 Wind Wielder", "skill": "Tornado Dance", "icon": "https://cdn.ags.lol/icon/wa_skill_01_8.png", "cores": [{"name": "Wind Wielder", "cat": "Order_Sun"}, {"name": "Umbrella Dance", "cat": "Order_Moon"}, {"name": "Driving Hit", "cat": "Order_Star"}], "summary": "Spam your highest damage skills non-stop, at a higher Mana cost. Wind Wielder, Umbrella Dance and Driving Hit."}, {"label": "333 / 331 Wind Blade", "skill": "Piercing Wind", "icon": "https://cdn.ags.lol/icon/wa_skill_01_12.png", "cores": [{"name": "Wind Blade", "cat": "Order_Sun"}, {"name": "Swift", "cat": "Order_Moon"}, {"name": "Gale Slash", "cat": "Order_Star"}], "summary": "Spam Piercing Wind as often as you can. Wind Blade, Swift and Gale Slash or Driving Hit."}], "ap": [[{"name": "Wind Fury", "lv": "1/1", "icon": "/images/passive/ark_passive_wa_1.png"}], [{"name": "Ventilation", "lv": "3/3", "icon": "/images/passive/ark_passive_01_54.webp"}], [], [{"name": "Space Cleave", "lv": "3/3", "icon": "/images/passive/ark_passive_wa_4.png"}, {"name": "Path of the Wind", "lv": "2/5", "icon": "/images/passive/ark_passive_wa_3.png"}]]}, {"id": "drizzle", "label": "Drizzle", "tagline": "Focuses on Weather Skills, building Meter then unleashing big damage.", "support": false, "order": 2, "icon": "/images/passive/ark_passive_01_56.png", "builds": [{"label": "Standard Drizzle", "skill": "Scorching Sun", "icon": "https://cdn.ags.lol/icon/wa_skill_01_19.png", "cores": [{"name": "Sun and Wind", "cat": "Order_Sun"}, {"name": "Graupel", "cat": "Order_Sun"}, {"name": "Scorching Sun", "cat": "Order_Moon"}], "summary": "Build meter with Weather Skills, then unleash big damage. Sun and Wind or Graupel, Scorching Sun and Hearth and Hospitality."}], "ap": [[{"name": "Drizzle", "lv": "3/3", "icon": "/images/passive/ark_passive_01_56.png"}], [{"name": "Rain Shield", "lv": "3/3", "icon": "/images/passive/ark_passive_wa_5.png"}], [{"name": "Sunny Day", "lv": "3/3", "icon": "/images/passive/ark_passive_01_21.png"}], [{"name": "Dazzling Days", "lv": "3/3", "icon": "/images/passive/ark_passive_wa_6.png"}]]}]}];
const CLASS_GUIDE = '/new/classes/'; // the upcoming new-player class selection guide
const TIERS = [
  { n: '1', name: 'Class', text: 'Your weapon, skills and playstyle.', w: '100%' },
  { n: '2', name: 'Specialization', text: 'Two per class, picked in the Ark Passive.', w: '62%' },
  { n: '3', name: 'Ark Grid', text: 'Cores that fine-tune your spec.', w: '30%' },
];
// Generic stand-in used before an example is picked (variant C starts here).
const TEMPLATE = { id: 'template', name: 'Your class', group: 'Any class', accent: '#c8a96e', specs: [
  { label: 'Spec A', tagline: 'One way to play your class.', builds: [{ label: 'Ark Grid build', cores: [] }, { label: 'Ark Grid build', cores: [] }] },
  { label: 'Spec B', tagline: 'The other way to play it.', builds: [{ label: 'Ark Grid build', cores: [] }, { label: 'Ark Grid build', cores: [] }] },
] };
const csScreen = document.querySelector('[data-screen="class"]');
const tree = csScreen.querySelector('[data-tree]');
const caption = csScreen.querySelector('[data-tree-caption]');
const DEFAULT_CAPTION = 'Hover any block to trace its path down the tree.';
let example = EXAMPLES[0];
const cur = () => example || TEMPLATE;
const coreImg = (x) => `/images/cores/LOA_Core_${x.cat}.webp`;
const tierHtml = (t, i, cls = 'tier') => `<div class="${cls}" style="--i:${i}"><i>${t.n}</i><b>${t.name}</b><small>${t.text}</small><span class="imp" style="--w:${t.w}"></span></div>`;

// Position of an element inside the tree, from layout offsets (blocks may still be mid entrance animation).
function posIn(el) {
  let x = 0, y = 0, n = el;
  while (n && n !== tree) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}
const node = (id) => tree.querySelector(`[data-node="${id}"]`);
// Connector shapes: 'down' elbows from a parent's bottom to a child's top; 'right' curves from a parent's right side to a child's left.
function edge(from, to, delay, shape = 'down') {
  const a = posIn(node(from)), b = posIn(node(to));
  let d, len;
  if (shape === 'right') {
    const x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2, mx = (x1 + x2) / 2;
    d = `M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`; len = Math.hypot(x2 - x1, y2 - y1) * 1.3;
  } else {
    const x1 = a.x + a.w / 2, y1 = a.y + a.h, x2 = b.x + b.w / 2, y2 = b.y, my = shape === 'late' ? y2 - 18 : (y1 + y2) / 2, s = Math.sign(x2 - x1), r = Math.min(8, Math.abs(x2 - x1) / 2);
    d = s ? `M${x1} ${y1} V${my - r} Q${x1} ${my} ${x1 + s * r} ${my} H${x2 - s * r} Q${x2} ${my} ${x2} ${my + r} V${y2}` : `M${x1} ${y1} V${y2}`;
    len = Math.abs(y2 - y1) + Math.abs(x2 - x1) + 20;
  }
  return `<path data-edge="${to}" style="--len:${len};--d:${delay}s" d="${d}"/>`;
}

// Hovering a block lights it, everything above it and everything below it.
function litSet(id) {
  const c = cur(), lit = new Set(['c']);
  const m = id.match(/^s(\d)(?:b(\d))?$/);
  if (id === 'c') c.specs.forEach((s, i) => { lit.add(`s${i}`); s.builds.forEach((_, j) => lit.add(`s${i}b${j}`)); });
  else if (m && m[2] === undefined) { lit.add(`s${m[1]}`); c.specs[m[1]].builds.forEach((_, j) => lit.add(`s${m[1]}b${j}`)); }
  else if (m) lit.add(`s${m[1]}`).add(id);
  return lit;
}
function captionFor(id) {
  const c = cur(), m = id.match(/^s(\d)(?:b(\d))?$/), s = m ? c.specs[m[1]] : null, b = s && m[2] !== undefined ? s.builds[m[2]] : null;
  const arrow = '<span class="arrow">→</span>';
  if (!example) return !s ? 'Every class starts here. Pick an example below to fill in the template.' : !b ? `<b>${s.label}</b>: every class has two specializations.` : '<b>Ark Grid build</b>: every spec has a few, each built around different cores.';
  return !s ? `Every <b>${c.name}</b> build starts here: ${c.specs.length} specializations and ${c.specs.reduce((n, x) => n + x.builds.length, 0)} Ark Grid builds below.`
    : !b ? `<b>${c.name}</b>${arrow}<b>${s.label}</b>: ${s.tagline} ${s.builds.length} Ark Grid builds.`
    : `<b>${c.name}</b>${arrow}<b>${s.label}</b>${arrow}<b>${b.label}</b>${b.cores.length ? `: ${b.cores.map((x) => x.name).join(', ')}.` : ''}`;
}
function lightPath(id) {
  const lit = litSet(id);
  tree.classList.add('hovering');
  tree.querySelectorAll('[data-node]').forEach((n) => n.classList.toggle('lit', lit.has(n.dataset.node)));
  tree.querySelectorAll('[data-edge]').forEach((p) => p.classList.toggle('lit', lit.has(p.dataset.edge)));
  if (caption) caption.innerHTML = captionFor(id);
}
function clearPath() {
  tree.classList.remove('hovering');
  tree.querySelectorAll('.lit').forEach((n) => n.classList.remove('lit'));
  if (caption) caption.innerHTML = example ? DEFAULT_CAPTION : 'This is the template every class follows. Pick an example below to fill it in.';
}
tree.addEventListener('pointerover', (e) => { const n = e.target.closest('[data-node]'); if (n) lightPath(n.dataset.node); });
tree.addEventListener('pointerleave', clearPath);
tree.addEventListener('pointerout', (e) => { if (!e.relatedTarget?.closest?.('[data-node]')) clearPath(); });

function setExample(id) {
  const next = id === 'template' ? null : EXAMPLES.find((c) => c.id === id);
  if (next === example) return;
  example = next;
  csScreen.querySelectorAll('[data-example]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.example === id)));
  tree.classList.add('out');
  setTimeout(() => {
    tree.classList.remove('out');
    tree.classList.add('swapped'); // variants can skip the entrance animations after the first view
    renderTree(); clearPath();
    tree.classList.remove('fade'); void tree.offsetWidth; tree.classList.add('fade');
  }, window.SWAP_OUT ?? 180);
}
csScreen.addEventListener('click', (e) => {
  const ex = e.target.closest('[data-example]');
  if (ex) setExample(ex.dataset.example);
  const step = e.target.closest('[data-step]');
  if (step) { const i = EXAMPLES.indexOf(example); setExample(EXAMPLES[(i + Number(step.dataset.step) + EXAMPLES.length) % EXAMPLES.length].id); }
  const role = e.target.closest('[data-role-pick]');
  if (role) {
    const sup = role.dataset.rolePick === 'support';
    csScreen.querySelectorAll('[data-role-pick]').forEach((x) => x.setAttribute('aria-pressed', String(x === role)));
    csScreen.querySelector('[data-role]')?.style.setProperty('--at', sup ? 1 : 0);
    csScreen.querySelector('[data-role-view="dps"]').hidden = sup;
    csScreen.querySelector('[data-role-view="support"]').hidden = !sup;
    if (!sup) renderTree();
  }
});
addEventListener('resize', () => drawLines());
window.redrawClassTree = () => drawLines();

// Placeholder copy from the guide team; the DPS type descriptions still need a final check.
const ENG_ICON = (n) => `https://cdn.ags.lol/icon/${n}.png`;
const DPS_TYPES = [
  { name: 'Hit Masters', engraving: 'Hit Master', icon: 'ability_233', text: 'Hit Masters do not have any positional requirements. They deal the same amount of damage no matter where they are relative to a boss.' },
  { name: 'Back Attackers', engraving: 'Ambush Master', icon: 'buff_148', text: "Back Attackers need to hit the boss' back with their skills to deal maximum damage." },
  { name: 'Front Attackers', engraving: 'Master Brawler', icon: 'ability_224', text: "Front Attackers need to hit the boss from the front. Since this is usually the most dangerous spot to be positioned, they are usually designed to be extra tanky and have inbuilt ways to ignore boss' attacks." },
];

function renderTree() {
  const c = cur(), idx = EXAMPLES.indexOf(c);
  tree.style.setProperty('--accent', c.accent);
  tree.innerHTML = `<svg class="tree-lines" aria-hidden="true"></svg>
    <section class="e-row e-1"><div class="e-body">
      <div class="e-text"><h3><i>1</i>Class</h3>
      <p>Your first choice is your class. On a new character it stays open the whole way through <b class="kw ab">Ark Booster</b>: switch as often as you like with <b>Class Change</b>, and it locks for good when Ark Booster ends. Check out our <a href="/">Class Showcase</a> for a brief preview of each class.</p></div>
      <div class="tnode d-class" data-node="c"><img class="art" src="${c.art}" alt=""><img class="emb" src="${c.emblem}" alt="">
        <div class="txt"><span class="kick">Example · ${c.group}</span><h3>${c.name}</h3></div></div>
      <div class="e-nav"><button type="button" data-step="-1" aria-label="Previous example">‹</button>${EXAMPLES.map((x) => `<button type="button" data-example="${x.id}" aria-pressed="${x === c}" aria-label="${x.name}"><img src="${x.emblem}" alt=""><span class="tip">${x.name}</span></button>`).join('')}<button type="button" data-step="1" aria-label="Next example">›</button></div>
    </div></section>
    <section class="e-row e-2"><div class="e-body">
      <div class="e-types">
        <p>There are <b>three different types of DPS classes</b> in Lost Ark. The community generally refers to them based on the core engraving name for their type.</p>
        <ul>${DPS_TYPES.map((t, i) => `<li style="--i:${i}"><span class="t-head"><img src="${ENG_ICON(t.icon)}" alt=""><span><b>${t.name}</b><small>${t.engraving}</small></span></span><p>${t.text}</p></li>`).join('')}</ul>
      </div>
      <div class="e-text"><h3><i>2</i>Ark Passive</h3>
      <p>Each class has two unique specializations, designated by the Ark Passive. These specs can have completely different playstyles, but can be swapped between at any time. In Ark Booster the game calls them <b>styles</b>, and you pick one when you create your character.</p></div>
      <div class="e-specs">${c.specs.map((s, i) => `<div class="tnode d-spec e-spec" style="--i:${i}" data-node="s${i}"><div class="d-spec-head"><img src="${s.icon}" alt=""><span><b>${s.label}</b><small>${s.tagline}</small></span></div></div>`).join('')}</div>
    </div></section>
    <div class="e-divider" aria-hidden="true"><span></span></div>
    <section class="e-row e-3"><div class="e-body">
      <div class="e-text"><h3><i>3</i>Ark Grid<img class="h-icon" src="/images/cores/LOA_Core_Order_Sun.webp" alt=""></h3>
      <p>Ark Grid is an endgame system that modifies your Ark Passive to lightly change the core playstyle of your class. Ark Booster hands you an Ark Grid partway through, so you can try a build before you lock in your class. For more information, see our <a href="/ark-grid/">Ark Grid Guide</a>.</p></div>
      <div class="e-builds">${c.specs.map((s, i) => `<div class="e-group"><div class="row">${s.builds.map((b, j) => `<div class="tnode e-build" style="--i:${i * 3 + j}" data-node="s${i}b${j}"><img class="sk" src="${b.icon}" alt=""><span class="b-text"><b>${b.label}</b><small>${b.summary || ''}</small></span></div>`).join('')}</div></div>`).join('')}</div>
    </div></section>`;
  requestAnimationFrame(drawLines);
}
function drawLines() {
  const svg = tree.querySelector('.tree-lines');
  if (!svg || !tree.offsetWidth) return;
  let html = '';
  cur().specs.forEach((s, i) => { html += edge('c', `s${i}`, .25, 'late'); s.builds.forEach((_, j) => { html += edge(`s${i}`, `s${i}b${j}`, .6 + j * .06, 'late'); }); });
  svg.innerHTML = html;
}
window.SWAP_OUT = 90; // quick, quiet swaps between example classes
renderTree();
clearPath();

// Gearing lives in gearing.js (two mockups). The old Character Profile version is in the scratch backup.
function movePglide() { window.gearingGlide?.(); }

// ─── Screens: one chapter at a time, picked in the side menu ───
const screens = [...document.querySelectorAll('[data-screen]')];
const menuLinks = [...document.querySelectorAll('[data-go]')];
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let currentScreen = null;

screens.forEach((el, i) => {
  const prev = screens[i - 1], next = screens[i + 1];
  const title = (x) => x.querySelector('h2').textContent;
  el.insertAdjacentHTML('beforeend', `<nav class="pager">${prev ? `<a class="prev" href="#${prev.dataset.screen}"><small>← Previous</small>${title(prev)}</a>` : ''}${next ? `<a class="next" href="#${next.dataset.screen}"><small>Next →</small>${title(next)}</a>` : ''}</nav>`);
});

function show(id) {
  const target = screens.find((x) => x.dataset.screen === id) ?? screens[0];
  if (target === currentScreen) return;
  const from = currentScreen;
  const dir = from && screens.indexOf(target) < screens.indexOf(from) ? -1 : 1;
  currentScreen = target;
  menuLinks.forEach((a) => { const on = a.dataset.go === target.dataset.screen; a.classList.toggle('on', on); if (on) a.classList.add('seen'); });
  const read = Math.round(new Set(menuLinks.filter((a) => a.classList.contains('seen')).map((a) => a.dataset.go)).size / screens.length * 100);
  // The menu is drawn twice (side column and the top nav's ☰ menu): update both.
  document.querySelectorAll('[data-progress]').forEach((b) => { b.style.width = read + '%'; });
  document.querySelectorAll('[data-progress-text]').forEach((p) => { p.textContent = read + '% read'; });
  const enter = () => {
    if (from) from.hidden = true;
    target.hidden = false;
    if (target.dataset.screen === 'content') moveGlide();
    if (target.dataset.screen === 'gear') movePglide();
    if (target.dataset.screen === 'class') window.redrawClassTree?.();
    if (!reduce.matches && from) target.animate([{ opacity: 0, transform: `translateX(${32 * dir}px)` }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.16,1,.3,1)' });
    if (from) scrollTo({ top: 0, behavior: reduce.matches ? 'auto' : 'smooth' });
  };
  if (from && !reduce.matches) from.animate([{ opacity: 1 }, { opacity: 0, transform: `translateX(${-24 * dir}px)` }], { duration: 180, easing: 'ease-in' }).finished.then(enter);
  else enter();
}
addEventListener('hashchange', () => show(location.hash.slice(1)));
// Picking a chapter in the top nav's ☰ menu closes it.
document.querySelectorAll('.nav-local [data-go]').forEach((a) => a.addEventListener('click', () => { a.closest('details').open = false; }));
show(location.hash.slice(1) || screens[0].dataset.screen);

addEventListener('resize', () => { moveGlide(); movePglide(); });
renderPicker();
render();
document.fonts?.ready.then(() => { moveGlide(); movePglide(); });
