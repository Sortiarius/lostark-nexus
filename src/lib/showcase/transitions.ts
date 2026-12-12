/**
 * The moving part of the stage. A class change opens the new backdrop through
 * the shape of the class emblem; a spec change wipes the backdrop only. Every
 * transition can be interrupted: the next one first settles the stage.
 */
import { cutoutStyle } from './art';
import type { ClientClass } from './client';
import { Particles } from './particles';
import { LayerVideo } from './video';

const OVERSHOOT = 'cubic-bezier(0.2, 1.25, 0.35, 1)';
const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
/** Longest wait for artwork that is still loading before the stage changes anyway. */
const ART_WAIT_MS = 700;

const preloaded = new Map<string, Promise<unknown>>();

function loadImage(src?: string): Promise<unknown> {
  if (!src) return Promise.resolve();
  let pending = preloaded.get(src);
  if (!pending) {
    const image = new Image();
    image.src = src;
    pending = image.decode().catch(() => {});
    preloaded.set(src, pending);
  }
  return pending;
}

interface Layer {
  element: HTMLElement;
  video?: LayerVideo;
  videoBase?: string;
}

export class StageView {
  private backdrop: HTMLElement;
  private emblem: HTMLElement;
  private names: HTMLElement[];
  private character: HTMLElement;
  private particles: Particles;
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  private layers: Layer[];
  private leaving: Element[] = [];
  private running = new Set<Animation>();
  private token = 0;
  private motion = false;
  private visible = !document.hidden;

  constructor(private root: HTMLElement) {
    const find = (selector: string) => root.querySelector<HTMLElement>(selector)!;
    this.backdrop = find('[data-backdrop]');
    this.emblem = find('[data-emblem]');
    this.names = Array.from(root.querySelectorAll<HTMLElement>('[data-name]'));
    this.character = find('[data-character]');
    this.particles = new Particles(root.querySelector<HTMLCanvasElement>('[data-particles]')!);
    this.layers = [{ element: this.backdrop.querySelector<HTMLElement>('.stage-layer')! }];

    document.addEventListener('visibilitychange', () => {
      this.visible = !document.hidden;
      this.applyMotion();
    });
    this.trackPointer();
  }

  preload(cls: ClientClass) {
    void loadImage(cls.art);
    void loadImage(cls.emblem);
  }

  setMotion(on: boolean) {
    this.motion = on;
    this.root.dataset.motion = on ? 'on' : 'off';
    if (!on) {
      this.root.style.removeProperty('--px');
      this.root.style.removeProperty('--py');
    }
    this.applyMotion();
  }

  /** First paint: the stage already shows the class, only the ambient parts start. */
  start(cls: ClientClass, video?: string) {
    this.particles.set(cls.particles, cls.accent);
    this.applyMotion();
    const layer = this.layers[0];
    if (video) {
      layer.videoBase = video;
      layer.video = new LayerVideo(layer.element, video, this.motion && this.visible);
    }
  }

  async showClass(cls: ClientClass, video: string | undefined, panel: HTMLElement, animate = true) {
    const token = ++this.token;
    await Promise.race([
      Promise.all([loadImage(cls.art), loadImage(cls.emblem)]),
      new Promise((resolve) => setTimeout(resolve, ART_WAIT_MS)),
    ]);
    // A newer selection was made while the artwork loaded.
    if (token !== this.token) return;
    this.settle();

    // Without animation, the colour must not fade in from the previous class either.
    this.root.style.transition = animate ? '' : 'none';
    this.root.style.setProperty('--accent', cls.accent);
    this.root.style.setProperty('--letters', String([...cls.title].length));
    this.particles.set(cls.particles, cls.accent);
    if (!this.motion) this.particles.clear();

    const layer = this.addLayer(cls, video);
    const oldCutouts = Array.from(this.character.children);
    const cutout = this.addCutout(cls);
    this.emblem.style.setProperty('--emblem', `url(${cls.emblem})`);
    for (const name of this.names) {
      name.replaceChildren(
        ...[...cls.title].map((letter) => {
          const span = document.createElement('span');
          span.textContent = letter;
          return span;
        }),
      );
    }

    this.leaving.push(...oldCutouts);
    if (!animate) return this.settle();
    if (this.reduced.matches) {
      this.fadeIn([layer.element, cutout], 200);
      return this.settleAfter(200, token);
    }

    for (const old of oldCutouts) {
      this.play(old, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-9%)' }], {
        duration: 240,
        easing: 'ease-in',
      });
    }
    this.openDoor(layer.element, cls.emblem);
    this.play(
      cutout,
      [
        { opacity: 0, transform: 'translateX(16%) scale(1.06)' },
        { opacity: 1, offset: 0.45 },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 700, delay: 200, easing: OVERSHOOT },
    );
    this.play(this.emblem, [{ opacity: 0, transform: 'scale(0.8)' }, { opacity: 0.3, transform: 'none' }], {
      duration: 600,
      delay: 320,
      easing: EASE_OUT,
    });
    for (const name of this.names) {
      Array.from(name.children).forEach((letter, index) => {
        this.play(
          letter,
          [
            { opacity: 0, transform: 'translate(-0.3em, 0.35em)', fontWeight: 300 },
            { opacity: 1, transform: 'none', fontWeight: 900 },
          ],
          { duration: 420, delay: 180 + index * 22, easing: EASE_OUT },
        );
      });
    }
    panel.querySelectorAll('[data-enter]:not([hidden])').forEach((item, index) => {
      this.play(item, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], {
        duration: 380,
        delay: 260 + index * 60,
        easing: EASE_OUT,
      });
    });
    this.settleAfter(1000, token);
  }

  /** Swaps the backdrop of the same class, for another spec or build. */
  showVideo(cls: ClientClass, video: string | undefined) {
    if (this.layers.at(-1)?.videoBase === video) return;
    const token = ++this.token;
    this.settle();
    const layer = this.addLayer(cls, video);
    if (this.reduced.matches) {
      this.fadeIn([layer.element], 200);
      return this.settleAfter(200, token);
    }
    this.play(
      layer.element,
      [
        { clipPath: 'polygon(100% 0, 100% 0, 100% 100%, 100% 100%)' },
        { clipPath: 'polygon(-20% 0, 100% 0, 100% 100%, -40% 100%)' },
      ],
      { duration: 420, easing: 'cubic-bezier(0.6, 0, 0.2, 1)' },
    );
    this.settleAfter(420, token);
  }

  /** Text that changed with the spec or build. */
  revealText(element: HTMLElement) {
    if (this.reduced.matches) return;
    element.animate([{ opacity: 0, transform: 'translateX(10px)' }, { opacity: 1, transform: 'none' }], {
      duration: 240,
      easing: EASE_OUT,
    });
  }

  // ── internals ────────────────────────────────────────────────────────────

  private openDoor(layer: HTMLElement, emblem: string) {
    const { width, height } = this.backdrop.getBoundingClientRect();
    const styles = getComputedStyle(this.emblem);
    const x = parseFloat(styles.left);
    const y = parseFloat(styles.top);
    const reach = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
    const door = Math.min(width, height) * 0.7;

    layer.style.maskImage = `url(${emblem}), radial-gradient(circle closest-side, #000 84%, transparent)`;
    layer.style.maskRepeat = 'no-repeat';
    layer.style.maskSize = 'var(--door) var(--door), var(--iris) var(--iris)';
    layer.style.maskPosition = ['--door', '--iris']
      .map((size) => `calc(${x}px - var(${size}) / 2) calc(${y}px - var(${size}) / 2)`)
      .join(', ');
    this.play(
      layer,
      [
        { '--door': '0px', '--iris': '0px', easing: EASE_OUT },
        { '--door': `${door}px`, '--iris': '0px', offset: 0.5, easing: 'cubic-bezier(0.7, 0, 0.6, 1)' },
        { '--door': `${reach * 3}px`, '--iris': `${(reach * 2) / 0.8}px` },
      ] as Keyframe[],
      { duration: 820 },
    );
  }

  private addLayer(cls: ClientClass, video?: string): Layer {
    const element = document.createElement('div');
    element.className = 'stage-layer';
    const wash = document.createElement('div');
    wash.className = 'stage-wash';
    if (cls.art) wash.style.setProperty('--art', `url(${cls.art})`);
    wash.style.setProperty('--wash', cls.accent);
    element.append(wash);
    this.backdrop.append(element);

    // Only the newest clip runs.
    this.layers.forEach((layer) => layer.video?.setPlaying(false));
    const layer: Layer = { element, videoBase: video };
    if (video) layer.video = new LayerVideo(element, video, this.motion && this.visible);
    this.layers.push(layer);
    return layer;
  }

  private addCutout(cls: ClientClass): HTMLElement {
    const image = new Image();
    image.className = 'showcase-cutout';
    image.alt = '';
    image.style.cssText = cutoutStyle(cls);
    if (cls.art) image.src = cls.art;
    this.character.append(image);
    return image;
  }

  private play(element: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
    const animation = element.animate(keyframes, { fill: 'both', ...options });
    this.running.add(animation);
  }

  private fadeIn(elements: Element[], duration: number) {
    for (const element of elements) this.play(element, [{ opacity: 0 }, { opacity: 1 }], { duration });
  }

  private settleAfter(ms: number, token: number) {
    window.setTimeout(() => {
      if (token === this.token) this.settle();
    }, ms + 60);
  }

  /** Jumps to the end state: one layer, one cutout, no running animation. */
  private settle() {
    this.running.forEach((animation) => animation.cancel());
    this.running.clear();
    this.leaving.forEach((element) => element.remove());
    this.leaving = [];
    while (this.layers.length > 1) {
      const old = this.layers.shift()!;
      old.video?.dispose();
      old.element.remove();
    }
    const current = this.layers[0].element.style;
    for (const name of ['mask-image', 'mask-repeat', 'mask-size', 'mask-position']) current.removeProperty(name);
  }

  private applyMotion() {
    const playing = this.motion && this.visible;
    this.particles.setPlaying(playing);
    this.layers.at(-1)?.video?.setPlaying(playing);
  }

  private trackPointer() {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let queued = false;
    this.root.addEventListener('pointermove', (event) => {
      if (!this.motion || queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        if (!this.motion) return;
        this.root.style.setProperty('--px', (1 - (event.clientX / window.innerWidth) * 2).toFixed(3));
        this.root.style.setProperty('--py', (1 - (event.clientY / window.innerHeight) * 2).toFixed(3));
      });
    });
  }
}
