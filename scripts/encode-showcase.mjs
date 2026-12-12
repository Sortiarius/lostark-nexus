/**
 * Encodes a raw gameplay capture into the files the showcase page plays.
 * Needs `ffmpeg` on the PATH.
 *
 *   npm run encode:showcase -- <capture> <class>/<spec> [start seconds] [length seconds]
 *   npm run encode:showcase -- capture.mp4 souleater/full-moon 12 15
 *
 * Writes to `public/media/showcase/` (gitignored): `.webm` and `.mp4` at
 * 1600×900, `-sm.mp4` for phones and a `.webp` poster. Upload that folder to
 * the bucket behind PUBLIC_MEDIA_BASE, then set `showcase.video` in the spec.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [input, name, start = '0', length = '15'] = process.argv.slice(2);

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!input || !name) fail('Usage: npm run encode:showcase -- <capture> <class>/<spec> [start] [length]');
if (!existsSync(input)) fail(`No such file: ${input}`);
if (!/^[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(name)) fail('The name must look like "souleater/full-moon".');
if (!(Number(start) >= 0) || !(Number(length) > 0)) fail('Start and length must be numbers of seconds.');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const output = join(root, 'public/media/showcase', name);
mkdirSync(dirname(output), { recursive: true });

const fit = (w, h) => `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},fps=30`;
const h264 = ['-c:v', 'libx264', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'];

const jobs = {
  '.webm': ['-vf', fit(1600, 900), '-c:v', 'libvpx-vp9', '-crf', '36', '-b:v', '2500k', '-row-mt', '1'],
  '.mp4': ['-vf', fit(1600, 900), ...h264, '-crf', '26', '-maxrate', '3500k', '-bufsize', '7000k'],
  '-sm.mp4': ['-vf', fit(960, 540), ...h264, '-crf', '28', '-maxrate', '1400k', '-bufsize', '2800k'],
  '.webp': ['-vf', fit(1600, 900), '-frames:v', '1', '-c:v', 'libwebp', '-quality', '78'],
};

for (const [suffix, options] of Object.entries(jobs)) {
  const file = output + suffix;
  const result = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-ss', start, '-t', length, '-i', input, '-an', ...options, file],
    { stdio: 'inherit' },
  );
  if (result.error) fail('Could not run ffmpeg. Install it and make sure it is on the PATH.');
  if (result.status !== 0) fail(`ffmpeg failed on ${file}`);
  console.log(`${file}  ${(statSync(file).size / 1048576).toFixed(1)} MB`);
}
