const MAX_SCALE = 5;
const DOUBLE_TAP_SCALE = 2.5;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PX = 24;
const DRAG_PX = 6;

let initialized = false;
let dialog: HTMLDialogElement;
let stage: HTMLDivElement;
let image: HTMLImageElement;
let caption: HTMLParagraphElement;
let trigger: HTMLElement | null = null;
let closedByEscape = false;

let scale = 1;
let x = 0;
let y = 0;
const pointers = new Map<number, { x: number; y: number }>();
let pressStart = { x: 0, y: 0 };
let dragged = false;
let pinchDistance = 1;
let pinchScale = 1;
let lastTap: { time: number; x: number; y: number } | null = null;

export function initLightbox() {
  if (initialized) return;
  initialized = true;

  dialog = document.createElement('dialog');
  dialog.className = 'lightbox';
  dialog.innerHTML = `
    <div class="lightbox-stage"><img alt="" draggable="false" /></div>
    <p class="lightbox-caption"></p>
    <button type="button" class="lightbox-close" aria-label="Close">&times;</button>`;
  document.body.append(dialog);

  stage = dialog.querySelector<HTMLDivElement>('.lightbox-stage')!;
  image = dialog.querySelector<HTMLImageElement>('img')!;
  caption = dialog.querySelector<HTMLParagraphElement>('.lightbox-caption')!;

  dialog.querySelector('.lightbox-close')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', () => (closedByEscape = true));
  dialog.addEventListener('close', onClose);
  stage.addEventListener('pointerdown', onPointerDown);
  stage.addEventListener('pointermove', onPointerMove);
  stage.addEventListener('pointerup', onPointerUp);
  stage.addEventListener('pointercancel', onPointerUp);
  stage.addEventListener('wheel', onWheel, { passive: false });
  document.addEventListener('click', onTriggerClick);
  document.addEventListener('keydown', onTriggerKey);
}

function triggerFrom(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>('[data-zoom-src]') : null;
}

function onTriggerClick(e: MouseEvent) {
  const el = triggerFrom(e.target);
  if (!el) return;
  e.preventDefault();
  open(el);
}

function onTriggerKey(e: KeyboardEvent) {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const el = triggerFrom(e.target);
  if (!el) return;
  e.preventDefault();
  open(el);
}

function open(source: HTMLElement) {
  trigger = source;
  const text = source.dataset.zoomCaption ?? '';
  image.src = source.dataset.zoomSrc ?? '';
  image.alt = text;
  caption.textContent = text;
  caption.hidden = !text;
  reset();
  dialog.showModal();
  document.documentElement.classList.add('lightbox-open');
}

function onClose() {
  document.documentElement.classList.remove('lightbox-open');
  const source = trigger;
  trigger = null;
  if (closedByEscape) {
    closedByEscape = false;
    setTimeout(() => (document.activeElement as HTMLElement | null)?.blur(), 0);
    return;
  }
  source?.focus();
}

function reset() {
  scale = 1;
  x = 0;
  y = 0;
  apply();
}

function apply() {
  image.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  stage.dataset.zoomed = String(scale > 1);
}

function clampView() {
  scale = Math.min(MAX_SCALE, Math.max(1, scale));
  if (scale === 1) {
    x = 0;
    y = 0;
    return;
  }
  const maxX = Math.max(0, (image.clientWidth * scale - stage.clientWidth) / 2);
  const maxY = Math.max(0, (image.clientHeight * scale - stage.clientHeight) / 2);
  x = Math.min(maxX, Math.max(-maxX, x));
  y = Math.min(maxY, Math.max(-maxY, y));
}

function distance() {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function onPointerDown(e: PointerEvent) {
  stage.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) {
    pressStart = { x: e.clientX, y: e.clientY };
    dragged = false;
  }
  if (pointers.size === 2) {
    pinchDistance = distance() || 1;
    pinchScale = scale;
    dragged = true;
  }
}

function onPointerMove(e: PointerEvent) {
  const last = pointers.get(e.pointerId);
  if (!last) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (pointers.size === 2) {
    scale = pinchScale * (distance() / pinchDistance);
  } else if (scale > 1) {
    x += e.clientX - last.x;
    y += e.clientY - last.y;
  }
  if (Math.hypot(e.clientX - pressStart.x, e.clientY - pressStart.y) > DRAG_PX) dragged = true;

  clampView();
  apply();
}

function onPointerUp(e: PointerEvent) {
  const isTap = pointers.size === 1 && !dragged && e.type === 'pointerup';
  pointers.delete(e.pointerId);
  if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
  if (isTap) registerTap(e);
}

function registerTap(e: PointerEvent) {
  const now = performance.now();
  const isDouble =
    !!lastTap &&
    now - lastTap.time < DOUBLE_TAP_MS &&
    Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < DOUBLE_TAP_PX;
  lastTap = isDouble ? null : { time: now, x: e.clientX, y: e.clientY };
  if (!isDouble) return;

  scale = scale > 1 ? 1 : DOUBLE_TAP_SCALE;
  x = 0;
  y = 0;
  clampView();
  apply();
}

function onWheel(e: WheelEvent) {
  e.preventDefault();
  scale *= Math.exp(-e.deltaY * 0.0015);
  clampView();
  apply();
}
