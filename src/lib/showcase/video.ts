/**
 * Gameplay clip of one backdrop layer. The poster shows as soon as it loads; the
 * clip starts only after the selection has settled, and fades in once it plays.
 * While motion is off, the poster or the paused clip stays.
 *
 * Clips are downloaded whole and played from memory. Safari only plays a video
 * URL whose server answers range requests, and Cloudflare Pages does not.
 */
const SETTLE_MS = 500;

export const posterOf = (base: string) => `${base}.webp`;

interface Events {
  onPlaying: () => void;
  /** There is no poster: something else has to fill the stage. */
  onMissing: () => void;
}

export class LayerVideo {
  private video?: HTMLVideoElement;
  private objectUrl?: string;
  private timer?: number;
  /** Set once loading has begun; aborted when the layer is gone. */
  private request?: AbortController;

  constructor(
    private layer: HTMLElement,
    private base: string,
    private playing: boolean,
    private events: Events,
  ) {
    const poster = new Image();
    poster.alt = '';
    poster.onerror = () => {
      poster.remove();
      events.onMissing();
    };
    poster.src = posterOf(base);
    layer.append(poster);
    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      void this.load();
    }, SETTLE_MS);
  }

  setPlaying(playing: boolean) {
    this.playing = playing;
    if (this.video) {
      if (playing) void this.video.play().catch(() => {});
      else this.video.pause();
    } else if (playing && this.timer === undefined) {
      void this.load();
    }
  }

  dispose() {
    window.clearTimeout(this.timer);
    this.request?.abort();
    this.removeVideo();
  }

  private async load() {
    // Nothing is downloaded while motion is off, and nothing twice.
    if (!this.playing || this.request) return;
    const { signal } = (this.request = new AbortController());
    const small = window.matchMedia('(max-width: 767px)').matches;
    const webm = document.createElement('video').canPlayType('video/webm; codecs="vp9"') !== '';
    const files = small ? ['-sm.mp4'] : webm ? ['.webm', '.mp4'] : ['.mp4'];
    for (const suffix of files) {
      const src = await this.download(this.base + suffix, signal);
      if (signal.aborted) return;
      if (src && (await this.show(src))) return;
      if (signal.aborted) return;
      this.removeVideo();
    }
  }

  /** URL of the clip in memory, or undefined when the file is missing. */
  private async download(url: string, signal: AbortSignal): Promise<string | undefined> {
    try {
      const response = await fetch(url, { signal });
      if (!response.ok) return undefined;
      const blob = await response.blob();
      if (signal.aborted) return undefined;
      this.objectUrl = URL.createObjectURL(blob);
      return this.objectUrl;
    } catch {
      // A bucket on another domain without CORS headers: let the browser stream it.
      return signal.aborted ? undefined : url;
    }
  }

  /** Resolves to false when the browser cannot play the file. */
  private show(src: string): Promise<boolean> {
    const video = document.createElement('video');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'auto';
    const result = new Promise<boolean>((resolve) => {
      video.addEventListener('loadeddata', () => resolve(true), { once: true });
      video.addEventListener('error', () => resolve(false), { once: true });
    });
    video.addEventListener(
      'playing',
      () => {
        video.classList.add('is-playing');
        this.events.onPlaying();
      },
      { once: true },
    );
    video.src = src;
    this.video = video;
    this.layer.append(video);
    if (this.playing) void video.play().catch(() => {});
    return result;
  }

  private removeVideo() {
    if (this.video) {
      this.video.pause();
      this.video.removeAttribute('src');
      // Frees the decoder; removing the element alone does not.
      this.video.load();
      this.video.remove();
      this.video = undefined;
    }
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = undefined;
  }
}
