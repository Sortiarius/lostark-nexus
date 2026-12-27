/**
 * Behaviour of the Tracer showcase (/tracer/). Markup contract:
 *
 *   [data-build-switch]              root; gets --accent and data-active-build
 *     [data-build-btn="<id>"]        toggle button (aria-pressed), data-accent="#hex"
 *     [data-build-panel="<id>"]      shown for the active build, hidden otherwise
 *
 *   [data-skill-window]              root
 *     [data-skill="<id>"]            skill tile (aria-selected)
 *     [data-skill-detail="<id>"]     shown for the selected skill
 *       [data-tripod="<tier>:<n>"]   tripod option (aria-pressed), one per tier
 *
 * Videos play only while visible on screen, and pause otherwise.
 */

function syncVideos(scope: ParentNode = document) {
  scope.querySelectorAll<HTMLVideoElement>('video[data-loop]').forEach((video) => {
    const shown = video.offsetParent !== null || getComputedStyle(video).position === 'fixed';
    const onScreen = video.dataset.onScreen !== 'false';
    if (shown && onScreen) {
      if (video.preload === 'none') video.preload = 'auto';
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
  });
}

const observer =
  'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
        for (const entry of entries) {
          (entry.target as HTMLElement).dataset.onScreen = String(entry.isIntersecting);
        }
        syncVideos();
      })
    : undefined;

function initBuildSwitch(root: HTMLElement) {
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-build-btn]'));
  const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-build-panel]'));
  const select = (id: string) => {
    root.dataset.activeBuild = id;
    for (const button of buttons) {
      const active = button.dataset.buildBtn === id;
      button.setAttribute('aria-pressed', String(active));
      // The accent follows the build across the whole page (skill window included).
      if (active && button.dataset.accent) {
        (root.closest<HTMLElement>('.tracer-page') ?? root).style.setProperty('--accent', button.dataset.accent);
      }
    }
    for (const panel of panels) panel.hidden = panel.dataset.buildPanel !== id;
    syncVideos();
  };
  for (const button of buttons) button.addEventListener('click', () => select(button.dataset.buildBtn!));
  const first = buttons.find((b) => b.getAttribute('aria-pressed') === 'true') ?? buttons[0];
  if (first) select(first.dataset.buildBtn!);
}

function initSkillWindow(root: HTMLElement) {
  const skills = Array.from(root.querySelectorAll<HTMLElement>('[data-skill]'));
  const details = Array.from(root.querySelectorAll<HTMLElement>('[data-skill-detail]'));
  const select = (id: string) => {
    for (const skill of skills) skill.setAttribute('aria-selected', String(skill.dataset.skill === id));
    for (const detail of details) detail.hidden = detail.dataset.skillDetail !== id;
    syncVideos();
  };
  for (const skill of skills) {
    skill.addEventListener('click', () => select(skill.dataset.skill!));
    skill.addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = skills[skills.indexOf(skill) + step];
      if (next) {
        next.focus();
        select(next.dataset.skill!);
      }
    });
  }

  for (const detail of details) {
    detail.querySelectorAll<HTMLButtonElement>('[data-tripod]').forEach((option) => {
      option.addEventListener('click', () => {
        const [tier] = option.dataset.tripod!.split(':');
        const pressed = option.getAttribute('aria-pressed') === 'true';
        detail.querySelectorAll<HTMLButtonElement>(`[data-tripod^="${tier}:"]`).forEach((other) => {
          other.setAttribute('aria-pressed', 'false');
        });
        option.setAttribute('aria-pressed', String(!pressed));
      });
    });
  }

  const first = skills.find((s) => s.getAttribute('aria-selected') === 'true') ?? skills[0];
  if (first) select(first.dataset.skill!);
}

/**
 * Generic tabs, used for clip pickers:
 *   [data-tabs] > [data-tab="<n>"] (aria-pressed) + [data-tab-panel="<n>"]
 */
function initTabs(root: HTMLElement) {
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-tab]'));
  const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-tab-panel]'));
  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      for (const other of tabs) other.setAttribute('aria-pressed', String(other === tab));
      for (const panel of panels) panel.hidden = panel.dataset.tabPanel !== tab.dataset.tab;
      syncVideos();
    });
  }
}

let started = false;

/** Safe to call from several components: only the first call does anything. */
export function initTracer() {
  if (started) return;
  started = true;
  document.querySelectorAll<HTMLElement>('[data-build-switch]').forEach(initBuildSwitch);
  document.querySelectorAll<HTMLElement>('[data-skill-window]').forEach(initSkillWindow);
  document.querySelectorAll<HTMLElement>('[data-tabs]').forEach(initTabs);
  document.querySelectorAll<HTMLVideoElement>('video[data-loop]').forEach((video) => observer?.observe(video));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) document.querySelectorAll<HTMLVideoElement>('video[data-loop]').forEach((v) => v.pause());
    else syncVideos();
  });
  syncVideos();
}
