/**
 * Generates the artwork of the class showcase on the home page from the class files:
 *
 *   - converts PNG cutouts named in `background:` to WebP and updates the path
 *   - cuts a tall portrait (home page) and a wide tile (class picker) around
 *     `showcase.portrait`
 *   - makes a small square emblem, used as a CSS mask, from `icon:`
 *   - downloads the base class crests of the class picker from the AGS CDN,
 *     unless they are already there
 *
 *   npm run data:showcase
 *
 * The original PNGs are left in place; delete them once nothing uses them.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const classDir = join(root, 'src/content/classes');
const publicDir = join(root, 'public');
const portraitDir = join(publicDir, 'images/showcase/portraits');
const tileDir = join(publicDir, 'images/showcase/tiles');
const emblemDir = join(publicDir, 'images/showcase/emblems');
const groupDir = join(publicDir, 'images/showcase/groups');

const PORTRAIT = { width: 132, height: 198 };
const TILE = { width: 360, height: 180 };
/** Width of the tile crop, relative to the portrait crop. */
const TILE_ZOOM = 2.1;
const EMBLEM = 512;
const CREST = 128;
/** Where the face sits inside the portrait, from the top. */
const FACE_Y = 0.4;

/**
 * Crest of each base class: https://cdn.ags.lol/icon/class_symbol_<number>.png.
 * The game has a male and a female crest for some; this is the one that covers
 * most of the group's classes.
 */
const CRESTS = {
  warriors: 12,
  'guardian-knights': 35,
  mages: 10,
  fighters: 6,
  gunners: 8,
  assassins: 18,
  specialists: 29,
};

const transparent = { r: 0, g: 0, b: 0, alpha: 0 };

const field = (yaml, name) => yaml.match(new RegExp(`^${name}:\\s*"?([^"\\r\\n]+?)"?\\s*$`, 'm'))?.[1];

/** Reads `portrait: { x: 0.7, y: 0.28, size: 0.2 }` from a class file. */
function portraitOf(yaml) {
  const line = yaml.match(/^\s+portrait:\s*\{([^}]*)\}/m)?.[1] ?? '';
  const number = (key, fallback) => Number(line.match(new RegExp(`\\b${key}:\\s*([\\d.]+)`))?.[1] ?? fallback);
  return { x: number('x', 0.5), y: number('y', 0.33), size: number('size', 0.2) };
}

for (const dir of [portraitDir, tileDir, emblemDir, groupDir]) await mkdir(dir, { recursive: true });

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

  const source = join(publicDir, background);
  const { width, height } = await sharp(source).metadata();
  const face = portraitOf(yaml);

  /** Cuts a box of `cropWidth` around the face and scales it to `size`. */
  async function cutFace(size, cropWidth, output) {
    const cropHeight = Math.round((cropWidth * size.height) / size.width);
    // Pad the artwork first, so a face near an edge still gets a full crop.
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
      .resize(size.width, size.height)
      .webp({ quality: 82 })
      .toFile(output);
  }
  const faceWidth = Math.round(face.size * width);
  await cutFace(PORTRAIT, faceWidth, join(portraitDir, `${id}.webp`));
  await cutFace(TILE, Math.round(faceWidth * TILE_ZOOM), join(tileDir, `${id}.webp`));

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

for (const [group, number] of Object.entries(CRESTS)) {
  const output = join(groupDir, `${group}.webp`);
  if (existsSync(output)) continue;
  const url = `https://cdn.ags.lol/icon/class_symbol_${number}.png`;
  const response = await fetch(url);
  if (!response.ok) {
    console.warn(`${group}: ${url} answered ${response.status}, skipped`);
    continue;
  }
  // The crests are 64px, white on a blue glow that fills the gaps too. Only the
  // red channel separates the shape from the glow, so it becomes the mask.
  const icon = await sharp(Buffer.from(await response.arrayBuffer()))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = icon.info;
  const red = Buffer.alloc(width * height);
  for (let i = 0; i < red.length; i++) red[i] = icon.data[i * 4 + 3] > 0 ? icon.data[i * 4] : 0;
  const large = await sharp(red, { raw: { width, height, channels: 1 } })
    .resize(CREST, CREST)
    .toColourspace('b-w')
    .raw()
    .toBuffer();
  const pixels = Buffer.alloc(CREST * CREST * 4, 255);
  for (let i = 0; i < large.length; i++) {
    pixels[i * 4 + 3] = Math.max(0, Math.min(255, (large[i] - 80) * 2.2));
  }
  const shape = await sharp(pixels, { raw: { width: CREST, height: CREST, channels: 4 } }).png().toBuffer();
  const trimmed = await sharp(shape).trim().png().toBuffer();
  await sharp(trimmed)
    .resize(CREST, CREST, { fit: 'contain', background: transparent })
    .webp({ lossless: true })
    .toFile(output);
  console.log(`${group}: crest downloaded`);
}
