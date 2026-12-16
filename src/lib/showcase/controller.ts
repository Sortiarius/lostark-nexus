/**
 * Selection on the class showcase: class, spec and build, kept in the URL as
 * `?class=…&spec=…&build=…`. All panels are already in the page; this only
 * switches them and tells the stage what to show.
 *
 * The first class comes from the URL, else from the last selection in this tab
 * (so that coming back through any link shows it again), else it is random.
 */
import { defaultVideo, type ClientClass, type ClientSpec } from './client';
import { StageView } from './transitions';

const MOTION_KEY = 'showcase-motion';
/** Last selection, for this tab only: a new visit starts on a random class. */
const SELECTION_KEY = 'showcase-selection';

interface Selection {
  class?: string;
  spec?: string;
  build?: string;
}

function readSelection(): Selection {
  try {
    return JSON.parse(sessionStorage.getItem(SELECTION_KEY) ?? '{}') as Selection;
  } catch {
    return {};
  }
}

function saveSelection(selection: Selection) {
  try {
    sessionStorage.setItem(SELECTION_KEY, JSON.stringify(selection));
  } catch {
    // Not remembered when storage is blocked.
  }
}

/** Next index for an arrow, Home or End key, or undefined for any other key. */
function stepIndex(key: string, index: number, count: number): number | undefined {
  if (key === 'ArrowRight' || key === 'ArrowDown') return (index + 1) % count;
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (index - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return undefined;
}

function readMotionPreference(): boolean {
  try {
    const stored = localStorage.getItem(MOTION_KEY);
    if (stored) return stored === 'on';
  } catch {
    // Storage can be blocked; use the defaults.
  }
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches && !connection?.saveData;
}

export function initShowcase() {
  const root = document.querySelector<HTMLElement>('[data-showcase]');
  const data = document.querySelector('[data-showcase-data]');
  if (!root || !data) return;

  const classes = JSON.parse(data.textContent ?? '[]') as ClientClass[];
  const stage = new StageView(root);
  const roster = root.querySelector<HTMLElement>('[data-roster]')!;
  const groups = Array.from(roster.querySelectorAll<HTMLElement>('[data-group]'), (element) => ({
    element,
    head: element.querySelector<HTMLButtonElement>('[data-group-head]')!,
    body: element.querySelector<HTMLElement>('.group-body')!,
    strip: element.querySelector<HTMLElement>('[data-tiles]')!,
    tiles: Array.from(element.querySelectorAll<HTMLButtonElement>('[data-class]')),
  }));
  type Group = (typeof groups)[number];
  const announce = root.querySelector<HTMLElement>('[data-announce]')!;
  const toggle = root.querySelector<HTMLButtonElement>('[data-motion-toggle]')!;

  let cls = classes.find((item) => item.id === root.dataset.class) ?? classes[0];
  let spec: ClientSpec | undefined = cls.specs[0];
  let buildId = spec?.defaultBuild;

  const panelOf = (id: string) => root.querySelector<HTMLElement>(`[data-class-panel="${CSS.escape(id)}"]`)!;
  const buildOf = () => spec?.builds.find((build) => build.id === buildId);
  const videoOf = () => buildOf()?.video ?? spec?.video;

  function writeUrl() {
    const url = new URL(location.href);
    url.searchParams.set('class', cls.id);
    for (const [key, value] of [['spec', spec?.id], ['build', buildId]] as const) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    history.replaceState(history.state, '', url);
    remember();
  }

  function remember() {
    saveSelection({ class: cls.id, spec: spec?.id, build: buildId });
  }

  /** Shows the current spec and build inside the current class panel. */
  function renderSpec() {
    const panel = panelOf(cls.id);
    const index = spec ? cls.specs.indexOf(spec) : 0;
    panel.querySelector<HTMLElement>('.spec-track')?.style.setProperty('--spec-index', String(index));
    panel.querySelectorAll<HTMLButtonElement>('[data-spec-tab]').forEach((tab) => {
      const on = tab.dataset.specTab === spec?.id;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
    });
    panel.querySelectorAll<HTMLElement>('[data-spec-panel]').forEach((item) => {
      item.hidden = item.dataset.specPanel !== spec?.id;
    });
    renderBuild();
  }

  function specPanel() {
    return panelOf(cls.id).querySelector<HTMLElement>(`[data-spec-panel="${CSS.escape(spec?.id ?? '')}"]`);
  }

  function renderBuild() {
    const panel = specPanel();
    const build = buildOf();
    if (!panel || !build) return;
    panel.querySelectorAll<HTMLButtonElement>('[data-build-btn]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.buildBtn === build.id));
    });
    panel.querySelectorAll<HTMLElement>('[data-build-detail]').forEach((detail) => {
      detail.hidden = detail.dataset.buildDetail !== build.id;
    });
    panel.querySelectorAll<HTMLElement>('[data-build-skills]').forEach((row) => {
      row.hidden = row.dataset.buildSkills !== build.id;
    });
    panel.querySelector<HTMLAnchorElement>('[data-guide-link]')?.setAttribute('href', build.href);
  }

  function select(next: ClientClass, specId?: string, wantedBuild?: string, animate = true) {
    const changed = next !== cls;
    cls = next;
    spec = cls.specs.find((item) => item.id === specId) ?? cls.specs[0];
    buildId = spec?.builds.find((build) => build.id === wantedBuild)?.id ?? spec?.defaultBuild;

    root!.dataset.class = cls.id;
    root!.querySelectorAll<HTMLElement>('[data-class-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.classPanel !== cls.id;
    });
    roster.style.setProperty('--accent', cls.accent);
    for (const group of groups) {
      const picked = group.tiles.find((tile) => tile.dataset.class === cls.id);
      group.element.dataset.picked = String(Boolean(picked));
      group.tiles.forEach((tile, index) => {
        tile.setAttribute('aria-checked', String(tile === picked));
        // Every group keeps one tile that Tab can reach.
        tile.tabIndex = tile === picked || (!picked && index === 0) ? 0 : -1;
      });
      if (picked) {
        openGroup(group);
        centerTile(group.strip, picked, animate);
      }
    }
    renderSpec();
    if (changed) void stage.showClass(cls, videoOf(), panelOf(cls.id), animate);
  }

  /** Shows the classes of one base class. One group is always open, and opening it selects nothing. */
  function openGroup(target: Group) {
    for (const group of groups) {
      const open = group === target;
      group.element.dataset.open = String(open);
      group.head.setAttribute('aria-expanded', String(open));
      group.body.inert = !open;
    }
  }

  /** Keeps the selected tile in view on the phone strip, without moving the page. */
  function centerTile(strip: HTMLElement, tile: HTMLElement, smooth: boolean) {
    if (strip.scrollWidth <= strip.clientWidth) return;
    const offset = tile.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    const calm = !smooth || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    strip.scrollTo({
      left: strip.scrollLeft + offset - (strip.clientWidth - tile.offsetWidth) / 2,
      behavior: calm ? 'instant' : 'smooth',
    });
  }

  function chooseClass(id: string | undefined) {
    const next = classes.find((item) => item.id === id);
    if (!next || next === cls) return;
    select(next);
    writeUrl();
    announce.textContent = `${cls.title}, ${spec?.label ?? ''}`;
  }

  function chooseSpec(index: number) {
    const next = cls.specs[index];
    if (!next || next === spec) return;
    spec = next;
    buildId = spec.defaultBuild;
    renderSpec();
    stage.showVideo(cls, videoOf());
    const panel = specPanel();
    if (panel) stage.revealText(panel);
    writeUrl();
    announce.textContent = spec.label;
  }

  function chooseBuild(id: string | undefined) {
    if (!id || id === buildId) return;
    const before = barWidths();
    buildId = id;
    renderBuild();
    slideBars(before);
    stage.showVideo(cls, videoOf());
    writeUrl();
    announce.textContent = buildOf()?.label ?? '';
  }

  const bars = () =>
    Array.from(specPanel()?.querySelectorAll<HTMLElement>('[data-build-detail]:not([hidden]) .build-rating-fill') ?? []);
  const barWidths = () => bars().map((bar) => bar.style.width);

  /** The new build's rating bars start from the values of the previous one. */
  function slideBars(from: string[]) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    bars().forEach((bar, index) => {
      bar.animate([{ width: from[index] ?? '0%' }, { width: bar.style.width }], { duration: 260, easing: 'ease-out' });
    });
  }

  // ── events ───────────────────────────────────────────────────────────────

  groups.forEach((group, position) => {
    group.head.addEventListener('click', () => openGroup(group));
    group.head.addEventListener('keydown', (event) => {
      const next = stepIndex(event.key, position, groups.length);
      if (next === undefined) return;
      event.preventDefault();
      groups[next].head.focus();
    });
    group.tiles.forEach((tile, index) => {
      const item = classes.find((entry) => entry.id === tile.dataset.class);
      tile.addEventListener('click', () => chooseClass(tile.dataset.class));
      tile.addEventListener('pointerenter', () => item && stage.preload(item, defaultVideo(item.specs[0])));
      tile.addEventListener('keydown', (event) => {
        const next = stepIndex(event.key, index, group.tiles.length);
        if (next === undefined) return;
        event.preventDefault();
        group.tiles[next].focus({ preventScroll: true });
        chooseClass(group.tiles[next].dataset.class);
      });
    });
  });

  root.addEventListener('click', (event) => {
    const target = event.target as Element;
    const tab = target.closest<HTMLElement>('[data-spec-tab]');
    if (tab) return chooseSpec(cls.specs.findIndex((item) => item.id === tab.dataset.specTab));
    const step = target.closest<HTMLElement>('[data-spec-step]');
    if (step && spec) {
      const count = cls.specs.length;
      return chooseSpec((cls.specs.indexOf(spec) + Number(step.dataset.specStep) + count) % count);
    }
    const build = target.closest<HTMLElement>('[data-build-btn]');
    if (build) chooseBuild(build.dataset.buildBtn);
  });

  root.addEventListener('keydown', (event) => {
    const tab = (event.target as Element).closest<HTMLElement>('[data-spec-tab]');
    if (!tab || !spec) return;
    const next = stepIndex(event.key, cls.specs.indexOf(spec), cls.specs.length);
    if (next === undefined) return;
    event.preventDefault();
    chooseSpec(next);
    panelOf(cls.id).querySelector<HTMLElement>(`[data-spec-tab="${CSS.escape(spec.id)}"]`)?.focus();
  });

  function setMotion(on: boolean) {
    stage.setMotion(on);
    toggle.setAttribute('aria-label', on ? 'Pause motion' : 'Play motion');
    toggle.title = on ? 'Pause motion' : 'Play motion';
  }
  toggle.addEventListener('click', () => {
    const on = root.dataset.motion !== 'on';
    setMotion(on);
    try {
      localStorage.setItem(MOTION_KEY, on ? 'on' : 'off');
    } catch {
      // Not remembered when storage is blocked.
    }
  });

  // ── first selection ──────────────────────────────────────────────────────

  setMotion(readMotionPreference());
  const params = new URLSearchParams(location.search);
  const linked = classes.find((item) => item.id === params.get('class'));
  const saved = readSelection();
  const remembered = classes.find((item) => item.id === saved.class);
  const from: Selection = linked
    ? { spec: params.get('spec') ?? undefined, build: params.get('build') ?? undefined }
    : remembered
      ? saved
      : {};
  const wanted = linked ?? remembered ?? classes[Math.floor(Math.random() * classes.length)];
  const moved = wanted !== cls;
  select(wanted, from.spec, from.build, false);
  if (!moved) stage.start(cls, videoOf());
  remember();
  delete document.documentElement.dataset.boot;
}
