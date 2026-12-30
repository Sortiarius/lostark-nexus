// Chapter 2 of /codex: Ark Booster's in-game windows, redrawn in HTML so they keep the game's layout
// and can be clicked through. Facts follow booster.js (Korean 12/23/2026 patch notes and the official guide).
import { LIMITS } from './booster.js';

const host = document.querySelector('[data-ab-windows]');
const SHIP = '/images/codex/ark-booster-ship.webp';
const BOOSTER_ICON = '/images/codex/ic/ark-booster.webp';

// ─── Start screen: the two boosters, what they need and cost, and what to expect while one runs ───
// Royal Crystals, with the in-game currency icon.
const rc = (n) => `<span class="rc"><img src="https://cdn.ags.lol/icon/money_5.png" alt="">${n}</span> Royal Crystals`;
const BOOSTERS = [
  { name: 'Ark Booster', kick: 'Any new or existing character', rows: [
    ['Requirement', 'Below item level 1725'],
    ['Free', '<b>1 ticket</b> per person'],
    ['More', `${rc('47,900')} each`],
    ['Start it', '<b>New character:</b> on the play style screen. <b>Existing:</b> Ark Booster Growth on the character screen.'],
  ], end: 'Ends at', goals: [['1725', 'Item Level'], ['2000+', 'Combat Power']] },
  { name: 'Ark Booster Plus', kick: 'One character per person', rows: [
    ['Requirement', 'Item level 1700 to 1740'],
    ['Free', '<b>1 character</b> per person. You can move it to another once, and progress carries over.'],
    ['Premium', `${rc('29,800')} adds a second chest at every goal`],
    ['Start it', 'Ark Booster Plus, on the left of the minimap'],
  ], end: 'Goal', goals: [['4,500', 'Combat Power']] },
];
function startWindow() {
  return `<div class="lw lw-start">
    <div class="lws-hero"><img src="${SHIP}" alt=""><span class="sun" aria-hidden="true"></span>
      <h4 class="lws-title"><small>Start screen</small>Ark Booster</h4></div>
    <div class="lw-body">
      <div class="lws-boosters">${BOOSTERS.map((b) => `<section class="lws-booster">
        <header><img src="${BOOSTER_ICON}" alt=""><span><small>${b.kick}</small><b>${b.name}</b></span></header>
        <dl>${b.rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
        <small class="lws-end">${b.end}</small>
        <div class="lws-plates">${b.goals.map(([v, k]) => `<div${k === 'Combat Power' ? ' class="cp"' : ''}><small>${k}</small><b>${v}</b></div>`).join('')}</div>
      </section>`).join('')}</div>
      <div class="lws-warn"><small>While Ark Booster is running</small><ul>${LIMITS.map(([b, t]) => `<li><b>${b}</b> ${t}</li>`).join('')}</ul></div>
      <div class="lw-btns"><button type="button" class="lw-btn gold lws-begin" data-use>Begin</button></div>
    </div>
  </div>`;
}

// ─── World map: the Ark Booster tab and its chapter tracker ───
const RISK = { r4: ['매우 위험', 'Very dangerous'], r3: ['위험', 'Dangerous'], r2: ['적정', 'Appropriate'], r1: ['안전', 'Safe'] };
// Where each chapter's request markers sit on the map, in percent. The last one is the final request.
const PINS = [
  [[24, 46], [38, 62], [30, 30], [61, 34]],
  [[48, 58], [57, 72], [69, 50], [79, 30]],
  [[22, 72], [41, 40], [52, 26], [72, 66]],
  [[63, 54], [80, 64], [86, 44], [90, 22]],
];
const CHAPTERS = [
  { text: 'Short requests against real content: Chaos Rifts, guardians and the Cube. A good first feel for your class.', risk: 'r4' },
  { text: 'The first request hands out an Ark Grid and gems, so you can try each style with an Ark Grid in place.', reported: true, risk: 'r3' },
  { text: 'Requests keep scaling with your Combat Power. A good time to narrow your shortlist down.', risk: 'r2' },
  { text: 'Clearing the final request ends Ark Booster. A popup asks you to confirm, and then your class locks.', risk: 'r2', last: true },
];
const map = { ch: 0, pin: 3 };
// Islands with ragged coastlines, drawn rather than copied from the game map: [x, y, width, height, seed].
const ISLES = [[150, 140, 170, 120, 1], [370, 330, 150, 110, 2], [580, 135, 110, 80, 3], [730, 380, 190, 110, 4], [230, 395, 90, 55, 5], [470, 205, 55, 40, 6], [870, 160, 90, 70, 7], [880, 290, 40, 30, 8], [60, 300, 45, 35, 9]];
function islePath([cx, cy, w, h, seed]) {
  let r = seed * 9301;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const n = 22, pts = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2, f = 0.72 + rnd() * 0.38 + (k % 5 === 0 ? -0.18 : 0);
    pts.push([cx + Math.cos(a) * (w / 2) * f, cy + Math.sin(a) * (h / 2) * f]);
  }
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2].map((v) => v.toFixed(1)).join(' ');
  return `M${mid(pts[n - 1], pts[0])}` + pts.map((p, k) => `Q${p.map((v) => v.toFixed(1)).join(' ')} ${mid(p, pts[(k + 1) % n])}`).join('') + 'Z';
}
const ISLANDS = ISLES.map(islePath);
function mapWindow() {
  const ch = CHAPTERS[map.ch], pins = PINS[map.ch], final = map.pin === pins.length - 1;
  const [kr, en] = RISK[ch.risk];
  const tip = final
    ? `<small class="risk ${ch.risk}"><span lang="ko">${kr}</span> ${en}</small><b>Chapter ${map.ch + 1} final request</b><p>${ch.last ? ch.text : 'Clearing it finishes the chapter and pays out any requests you skipped.'}</p><p class="dim">The risk tag follows your Combat Power. Go in once it reads <span lang="ko">적정</span> (Appropriate).</p>`
    : `<small>Request</small><b>Chapter ${map.ch + 1} request</b><p>${ch.text}</p><p class="dim">Each request shows its goal and rewards before you go in: growth materials, gold and gear, scaled to your Combat Power.</p>${ch.reported ? '<span class="flag">Player reports</span>' : ''}`;
  const [px, py] = pins[map.pin];
  return `<div class="lw lw-map">
    <div class="lwm-view">
      <svg class="lwm-sea" viewBox="0 0 960 460" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs><radialGradient id="lwm-glow" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="#1f4f63"/><stop offset="1" stop-color="#0b1d2a"/></radialGradient>
        <linearGradient id="lwm-land" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#7f8a4a"/><stop offset=".45" stop-color="#9a8556"/><stop offset="1" stop-color="#6f5b3a"/></linearGradient>
        <pattern id="lwm-wave" width="26" height="12" patternUnits="userSpaceOnUse"><path d="M0 8q6.5-6 13 0t13 0" fill="none" stroke="rgba(150,210,230,.07)" stroke-width="1.2"/></pattern></defs>
        <rect width="960" height="460" fill="url(#lwm-glow)"/><rect width="960" height="460" fill="url(#lwm-wave)"/>
        ${ISLANDS.map((d) => `<path d="${d}" class="shallow"/>`).join('')}${ISLANDS.map((d) => `<path d="${d}" class="isle"/><path d="${d}" class="isle-top"/>`).join('')}
        <path class="route" d="${pins.map(([x, y], i) => `${i ? 'L' : 'M'}${x * 9.6} ${y * 4.6}`).join(' ')}"/>
      </svg>
      <div class="lwm-tracker">
        <small><img src="${BOOSTER_ICON}" alt="">Ark Booster</small>
        <div role="tablist" aria-label="Chapters">${CHAPTERS.map((_, i) => `<button type="button" role="tab" data-ch="${i}" aria-selected="${i === map.ch}" class="${i < map.ch ? 'done' : ''}" aria-label="Chapter ${i + 1}"><span><b>${i + 1}</b></span></button>`).join('<i></i>')}</div>
      </div>
      ${pins.map(([x, y], i) => {
        const last = i === pins.length - 1;
        return `<button type="button" class="lwm-pin${last ? ' final' : ''}" data-pin="${i}" aria-pressed="${i === map.pin}" aria-label="${last ? 'Final request' : `Request ${i + 1}`}" style="left:${x}%;top:${y}%">${last ? `<em class="${ch.risk}" lang="ko">${kr}</em>` : ''}<span></span></button>`;
      }).join('')}
      <div class="lwm-tip ${px > 55 ? 'left' : 'right'}" style="--x:${px}%;--y:${py}%" aria-live="polite">${tip}</div>
      <div class="lwm-foot"><span class="lw-btn" title="Swap between your class's two styles">Style Change</span><span class="lw-btn hi" title="Switch to another class, until Ark Booster ends">Class Change</span></div>
    </div>
  </div>`;
}

// ─── The window picker ───
const WINDOWS = [
  { id: 'start', name: 'Start screen', draw: startWindow, caption: 'Both boosters at a glance. Press Begin to follow a run on the world map.' },
  { id: 'map', name: 'World map', draw: mapWindow, caption: 'Open the World Map (M) and pick the Ark Booster tab. The tracker at the top left shows your chapter. Each chapter ends in a final request marked in red, and the buttons at the bottom switch your style and class.' },
];
let at = 0;
function render(animate = true) {
  const w = WINDOWS[at];
  host.innerHTML = `<div class="abw-pick" role="tablist" aria-label="In-game windows">${WINDOWS.map((x, i) => `<button type="button" role="tab" data-win="${i}" aria-selected="${i === at}">${x.name}</button>`).join('')}</div>
    <div class="abw-stage${animate ? ' in' : ''}">${w.draw()}</div>
    <p class="abw-cap">${w.caption}</p>`;
}
host?.addEventListener('click', (e) => {
  const t = (s) => e.target.closest(s);
  let x;
  if ((x = t('[data-win]'))) { at = +x.dataset.win; render(); }
  else if (t('[data-use]')) { at = 1; map.ch = 0; map.pin = 0; render(); }
  else if ((x = t('[data-ch]'))) { map.ch = +x.dataset.ch; map.pin = PINS[map.ch].length - 1; render(false); }
  else if ((x = t('[data-pin]'))) { map.pin = +x.dataset.pin; render(false); }
});
if (host) render(false);
