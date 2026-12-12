/**
 * Gameplay clip of one backdrop layer. The poster shows as soon as it loads; the
 * clip starts only after the selection has settled, and fades in once it plays.
 * When a file is missing, the layer keeps its blurred artwork.
 */
const SETTLE_MS = 500;

export class LayerVideo {
  private video?: HTMLVideoElement;
  private timer?: number;

  constructor(
    private layer: HTMLElement,
    private base: string,
    private playing: boolean,
  ) {
    const poster = new Image();
    poster.alt = '';
    poster.onerror = () => poster.remove();
    poster.src = `${base}.webp`;
    layer.append(poster);
    this.timer = window.setTimeout(() => this.load(), SETTLE_MS);
  }

  setPlaying(playing: boolean) {
    this.playing = playing;
    if (!this.video) {
      if (playing && this.timer === undefined) this.load();
      return;
    }
    if (playing) void this.video.play().catch(() => {});
    else this.video.pause();
  }

  dispose() {
    window.clearTimeout(this.timer);
    if (!this.video) return;
    this.video.pause();
    this.video.replaceChildren();
    this.video.removeAttribute('src');
    // Drops the connection; removing the element alone keeps the download going.
    this.video.load();
    this.video.remove();
    this.video = undefined;
  }

  private load() {
    this.timer = undefined;
    // Nothing is downloaded while motion is off.
    if (!this.playing) return;
    const video = document.createElement('video');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'auto';
    const small = window.matchMedia('(max-width: 767px)').matches;
    const files: [string, string][] = small
      ? [[`${this.base}-sm.mp4`, 'video/mp4']]
      : [
          [`${this.base}.webm`, 'video/webm'],
          [`${this.base}.mp4`, 'video/mp4'],
        ];
    for (const [src, type] of files) {
      const source = document.createElement('source');
      source.src = src;
      source.type = type;
      video.append(source);
    }
    video.addEventListener('playing', () => video.classList.add('is-playing'), { once: true });
    this.video = video;
    this.layer.append(video);
    void video.play().catch(() => {});
  }
}
