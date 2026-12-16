/**
 * Encodes a raw gameplay capture into the files the showcase page plays.
 * Needs `ffmpeg` on the PATH.
 *
 *   npm run encode:showcase -- <capture> <class>/<spec> [start] [length] [crop]
 *   npm run encode:showcase -- capture.mp4 souleater/full-moon 12 15
 *   npm run encode:showcase -- capture.mp4 scrapper/ultimate-skill-taijutsu 27 7 1306:734:650:170
 *
 * Start and length are in seconds. `crop` is width:height:x:y in pixels of the
 * capture, to cut off the game interface; keep it close to 16:9. The last half
 * second blends into the start, so the clip loops without a jump.
 *
 * Writes to `public/media/showcase/`: `.webm` and `.mp4` at up to 1600×900,
 * `-sm.mp4` for phones and a `.webp` poster. Then set `showcase.video` in the spec.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Seconds of overlap between the end and the start. */
const BLEND = 0.5;

const [input, name, start = '0', length = '15', crop] = process.argv.slice(2);

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!input || !name) fail('Usage: npm run encode:showcase -- <capture> <class>/<spec> [start] [length] [crop]');
if (!existsSync(input)) fail(`No such file: ${input}`);
if (!/^[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(name)) fail('The name must look like "souleater/full-moon".');
if (!(Number(start) >= 0) || !(Number(length) > BLEND * 4)) {
  fail(`Start and length must be numbers of seconds, and the length more than ${BLEND * 4}.`);
}
if (crop && !/^\d+:\d+:\d+:\d+$/.test(crop)) fail('The crop must look like "1306:734:650:170" (width:height:x:y).');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const output = join(root, 'public/media/showcase', name);
mkdirSync(dirname(output), { recursive: true });

/** 16:9 at the wanted width, without enlarging a small crop: the browser does that just as well. */
function filter(wanted) {
  const width = Math.floor(Math.min(wanted, crop ? Number(crop.split(':')[0]) : wanted) / 2) * 2;
  const height = Math.round((width * 9) / 32) * 2;
  return [
    `[0:v]${crop ? `crop=${crop},` : ''}scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos,` +
      `crop=${width}:${height},setsar=1,fps=30,split[a][b]`,
    `[a]trim=0:${BLEND},setpts=PTS-STARTPTS[head]`,
    `[b]trim=${BLEND},setpts=PTS-STARTPTS[body]`,
    `[body][head]xfade=duration=${BLEND}:offset=${Number(length) - BLEND * 2},format=yuv420p[out]`,
  ].join(';');
}
const h264 = ['-c:v', 'libx264', '-preset', 'slow', '-movflags', '+faststart'];

const jobs = {
  '.webm': [1600, '-c:v', 'libvpx-vp9', '-crf', '36', '-b:v', '2500k', '-row-mt', '1'],
  '.mp4': [1600, ...h264, '-crf', '26', '-maxrate', '3500k', '-bufsize', '7000k'],
  '-sm.mp4': [960, ...h264, '-crf', '28', '-maxrate', '1400k', '-bufsize', '2800k'],
  '.webp': [1600, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '78'],
};

for (const [suffix, [width, ...options]] of Object.entries(jobs)) {
  const file = output + suffix;
  const args = ['-v', 'error', '-y', '-ss', start, '-t', length, '-i', input];
  args.push('-filter_complex', filter(width), '-map', '[out]', '-an', ...options, file);
  const result = spawnSync('ffmpeg', args, { stdio: 'inherit' });
  if (result.error) fail('Could not run ffmpeg. Install it and make sure it is on the PATH.');
  if (result.status !== 0) fail(`ffmpeg failed on ${file}`);
  console.log(`${file}  ${(statSync(file).size / 1048576).toFixed(1)} MB`);
}
