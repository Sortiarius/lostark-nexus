/** Ambient particles in the class colour. One small canvas, paused when motion is off or the tab is hidden. */
interface Preset {
  count: number;
  /** Radius range in px. */
  size: [number, number];
  /** Horizontal and vertical speed ranges in px per second. */
  vx: [number, number];
  vy: [number, number];
  sway: number;
  shape: 'dot' | 'petal' | 'streak';
}

const PRESETS: Record<string, Preset> = {
  embers: { count: 46, size: [0.8, 2.4], vx: [-12, 18], vy: [-70, -22], sway: 16, shape: 'dot' },
  petals: { count: 24, size: [3, 7], vx: [-46, -14], vy: [18, 46], sway: 26, shape: 'petal' },
  sparks: { count: 30, size: [0.7, 1.5], vx: [40, 130], vy: [-60, -14], sway: 4, shape: 'streak' },
  motes: { count: 40, size: [0.8, 2.8], vx: [-7, 7], vy: [-12, 4], sway: 12, shape: 'dot' },
};

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  alpha: number;
}

const between = ([min, max]: [number, number]) => min + Math.random() * (max - min);

export class Particles {
  private context: CanvasRenderingContext2D | null;
  private preset = PRESETS.motes;
  private color = '#ffffff';
  private items: Particle[] = [];
  private width = 0;
  private height = 0;
  private frame = 0;
  private last = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.context = canvas.getContext('2d');
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  set(name: string, color: string) {
    this.preset = PRESETS[name] ?? PRESETS.motes;
    this.color = color;
    this.items = Array.from({ length: this.preset.count }, () => this.spawn());
  }

  setPlaying(playing: boolean) {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    if (!playing) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  clear() {
    this.context?.clearRect(0, 0, this.width, this.height);
  }

  private spawn(): Particle {
    return {
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      vx: between(this.preset.vx),
      vy: between(this.preset.vy),
      size: between(this.preset.size),
      phase: Math.random() * Math.PI * 2,
      alpha: 0.25 + Math.random() * 0.6,
    };
  }

  private resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.width * ratio);
    this.canvas.height = Math.round(this.height * ratio);
    this.context?.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.items = this.items.map(() => this.spawn());
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const context = this.context;
    if (!context) return;
    const seconds = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    this.clear();
    context.fillStyle = this.color;
    context.strokeStyle = this.color;

    const margin = 30;
    for (const item of this.items) {
      item.phase += seconds * 1.4;
      item.x += (item.vx + Math.sin(item.phase) * this.preset.sway) * seconds;
      item.y += item.vy * seconds;
      // Wrap around the edges instead of popping in and out.
      if (item.x < -margin) item.x = this.width + margin;
      if (item.x > this.width + margin) item.x = -margin;
      if (item.y < -margin) item.y = this.height + margin;
      if (item.y > this.height + margin) item.y = -margin;

      // Fainter on the text side.
      const side = 0.25 + 0.75 * Math.min(1, Math.max(0, item.x / this.width - 0.2) * 2);
      context.globalAlpha = item.alpha * side * (0.7 + 0.3 * Math.sin(item.phase * 2));
      context.beginPath();
      if (this.preset.shape === 'streak') {
        context.lineWidth = item.size;
        context.moveTo(item.x, item.y);
        context.lineTo(item.x - item.vx * 0.12, item.y - item.vy * 0.12);
        context.stroke();
      } else if (this.preset.shape === 'petal') {
        context.ellipse(item.x, item.y, item.size, item.size * (0.3 + 0.3 * Math.abs(Math.cos(item.phase))), item.phase, 0, Math.PI * 2);
        context.fill();
      } else {
        context.arc(item.x, item.y, item.size, 0, Math.PI * 2);
        context.fill();
      }
    }
  };
}
