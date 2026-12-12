/**
 * Generates the artwork of the class showcase (`/classes/`) from the class files:
 *
 *   - converts PNG cutouts named in `background:` to WebP and updates the path
 *   - cuts a roster portrait around `showcase.portrait`
 *   - makes a small square emblem, used as a CSS mask, from `icon:`
 *
 *   npm run data:showcase
 *
 * The original PNGs are left in place; delete them once nothing uses them.
 */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const classDir = join(root, 'src/content/classes');
const publicDir = join(root, 'public');
const portraitDir = join(publicDir, 'images/showcase/portraits');
const emblemDir = join(publicDir, 'images/showcase/emblems');

const PORTRAIT = { width: 132, height: 198 };
const EMBLEM = 512;
/** Where the face sits inside the portrait, from the top. */
const FACE_Y = 0.4;

const field = (yaml, name) => yaml.match(new RegExp(`^${name}:\\s*"?([^"\\r\\n]+?)"?\\s*$`, 'm'))?.[1];

/** Reads `portrait: { x: 0.7, y: 0.28, size: 0.2 }` from a class file. */
function portraitOf(yaml) {
  const line = yaml.match(/^\s+portrait:\s*\{([^}]*)\}/m)?.[1] ?? '';
  const number = (key, fallback) => Number(line.match(new RegExp(`\\b${key}:\\s*([\\d.]+)`))?.[1] ?? fallback);
  return { x: number('x', 0.5), y: number('y', 0.33), size: number('size', 0.2) };
}

await mkdir(portraitDir, { recursive: true });
await mkdir(emblemDir, { recursive: true });

for (const file of (await readdir(classDir)).filter((name) => name.endsWith('.yaml'))) {
  const id = file.replace(/\.yaml$/, '');
  const path = join(classDir, file);
  let yaml = await readFile(path, 'utf8');

  let background = field(yaml, 'background');
  if (!background) {
    console.warn(`${id}: no background, skipped`);
    continue;
  }
  if (/\.png$/i.test(background)) {
    const webp = background.replace(/\.png$/i, '.webp');
    await sharp(join(publicDir, background)).webp({ quality: 84, alphaQuality: 90 }).toFile(join(publicDir, webp));
    yaml = yaml.replace(background, webp);
    await writeFile(path, yaml);
    background = webp;
  }

  // Pad the artwork first, so a face near an edge still gets a full crop.
  const source = join(publicDir, background);
  const { width, height } = await sharp(source).metadata();
  const face = portraitOf(yaml);
  const cropWidth = Math.round(face.size * width);
  const cropHeight = Math.round((cropWidth * PORTRAIT.height) / PORTRAIT.width);
  const transparent = { r: 0, g: 0, b: 0, alpha: 0 };
  const padded = await sharp(source)
    .extend({ top: cropHeight, bottom: cropHeight, left: cropWidth, right: cropWidth, background: transparent })
    .png()
    .toBuffer();
  await sharp(padded)
    .extract({
      left: Math.round(face.x * width + cropWidth / 2),
      top: Math.round(face.y * height + cropHeight * (1 - FACE_Y)),
      width: cropWidth,
      height: cropHeight,
    })
    .resize(PORTRAIT.width, PORTRAIT.height)
    .webp({ quality: 82 })
    .toFile(join(portraitDir, `${id}.webp`));

  // Trim first: the source icons have very different empty margins.
  const icon = field(yaml, 'icon');
  if (icon) {
    const trimmed = await sharp(join(publicDir, icon), { density: 300 }).ensureAlpha().trim().png().toBuffer();
    await sharp(trimmed)
      .resize(EMBLEM, EMBLEM, { fit: 'contain', background: transparent })
      .webp({ quality: 70, alphaQuality: 90 })
      .toFile(join(emblemDir, `${id}.webp`));
  }
  console.log(`${id}: done`);
}
