/**
 * Generates the Open Graph (link preview) image of each class page from the official class
 * artwork on the Korean Lost Ark site (https://lostark.game.onstove.com/Class).
 *
 * Each class there is drawn from two layers: a scenery image (`class_bg.jpg`, 2560×1080) and
 * a character cutout (`class_character.webp`), placed over it by per-class CSS rules in
 * information.pc.css. This script reads those rules, rebuilds the composite the way the class
 * detail page shows it on a wide screen, crops it to 1.91:1 around the character, stamps the
 * site logo in the bottom-right corner and writes
 *
 *   public/images/og/<class>.jpg   1200×630
 *
 * where <class> is the class id of the site (src/content/classes/<class>.yaml).
 *
 *   npm run data:og
 *
 * Downloads are cached in node_modules/.cache/og-art; pass --refresh to fetch them again
 * (for example after the KR site updates a class's art).
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public/images/og');
const cacheDir = join(root, 'node_modules/.cache/og-art');
const refresh = process.argv.includes('--refresh');

const CDN = 'https://cdn-lostark.game.onstove.com';
const CSS_URL = `${CDN}/2018/obt/assets/css/information.pc.css`;

/** Site class id → KR class key (the `data-class` of the KR class page). */
const KR_CLASSES = {
  berserker: 'berserker',
  destroyer: 'destroyer',
  gunlancer: 'warlord',
  paladin: 'holyknight',
  slayer: 'slayer',
  valkyrie: 'valkyrie',
  guardianknight: 'guardianknight',
  arcanist: 'arcana',
  bard: 'bard',
  sorceress: 'sorceress',
  summoner: 'summoner',
  breaker: 'breaker',
  glaivier: 'lancemaster',
  scrapper: 'infighter',
  soulfist: 'soulmaster',
  striker: 'striker',
  wardancer: 'battlemaster',
  artillerist: 'blaster',
  deadeye: 'devilhunter',
  gunslinger: 'gunslinger',
  machinist: 'scouter',
  sharpshooter: 'hawkeye',
  tracer: 'tracer',
  deathblade: 'blade',
  reaper: 'reaper',
  shadowhunter: 'demonic',
  souleater: 'souleater',
  aeromancer: 'aeromancer',
  artist: 'artist',
  dimensionalist: 'dimensionmaster',
  wildsoul: 'wildsoul',
};

/** The KR class detail page: the art box is this tall, the character layer this wide. */
const STAGE_HEIGHT = 980;
const CHARACTER_BOX = 1680;

const OG = { width: 1200, height: 630 };

/** Site logo stamped in the bottom-right corner: white on transparent, with a soft shadow under it. */
const LOGO = { file: join(root, 'public/images/nexus_trimmed.png'), size: 120, margin: 28, shadowBlur: 10, shadowOpacity: 0.7 };

/** The logo and its shadow, as composite layers for a 1200×630 image. */
async function logoLayers() {
  const logo = await sharp(LOGO.file).resize(LOGO.size, LOGO.size, { fit: 'inside' }).toBuffer();
  const { width, height } = await sharp(logo).metadata();
  // The shadow layer has room around the logo for the blur to spread.
  const pad = LOGO.shadowBlur * 3;
  // The logo's shape in black, padded with transparency, then blurred. Separate pipelines:
  // sharp runs the operations of one pipeline in its own fixed order, not the order written.
  const black = await sharp(logo)
    .ensureAlpha()
    .linear([0, 0, 0, LOGO.shadowOpacity], [0, 0, 0, 0])
    .png()
    .toBuffer();
  const padded = await sharp(black)
    .extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  const shadow = await sharp(padded).blur(LOGO.shadowBlur).png().toBuffer();
  const left = OG.width - LOGO.margin - width;
  const top = OG.height - LOGO.margin - height;
  return [
    { input: shadow, left: left - pad, top: top - pad },
    { input: logo, left, top },
  ];
}

async function fetchCached(url, name) {
  const file = join(cacheDir, name);
  if (!refresh && existsSync(file)) return readFile(file);
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  await writeFile(file, buffer);
  return buffer;
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The layers of one KR class, from information.pc.css. */
function layersOf(css, kr) {
  const key = escape(kr);
  const bg = css.match(new RegExp(`\\[data-class=${key}\\] \\.class-detail-art:before\\{background-image:url\\(([^)]+)\\)`));
  // Wide-screen rule (≥ 1920px): the character's left edge is <x> px from the left of the
  // 1680px character box, plus the overflow outside it; its top edge is <y> px.
  const character = css.match(
    new RegExp(
      `\\[data-class=${key}\\] \\.class-detail-character:before\\{background:url\\(([^)]+)\\) no-repeat;` +
        `background-position:calc\\((-?[\\d.]+)px \\+ var\\(--detail-character-overflow\\)\\) (-?[\\d.]+)px`,
    ),
  );
  if (!bg || !character) throw new Error(`No class detail art for "${kr}" in information.pc.css`);
  return { bg: CDN + bg[1], character: CDN + character[1], x: Number(character[2]), y: Number(character[3]) };
}

/** Rebuilds the class detail page's art: the scenery scaled to cover the stage, the character over it. */
async function composite(kr, layers) {
  const bgBuffer = await fetchCached(layers.bg, `${kr}-bg.jpg`);
  const characterBuffer = await fetchCached(layers.character, `${kr}-character.webp`);

  const bgMeta = await sharp(bgBuffer).metadata();
  const scale = STAGE_HEIGHT / bgMeta.height;
  const width = Math.round(bgMeta.width * scale);
  const scenery = await sharp(bgBuffer).resize(width, STAGE_HEIGHT).toBuffer();

  // Both layers are centred on the screen, so the character box starts this far into the scenery.
  const left = Math.round(layers.x + (width - CHARACTER_BOX) / 2);
  const top = Math.round(layers.y);

  // sharp cannot composite an overlay that sticks out of the base: keep the visible part.
  const meta = await sharp(characterBuffer).metadata();
  const visible = {
    left: Math.max(0, -left),
    top: Math.max(0, -top),
    right: Math.min(meta.width, width - left),
    bottom: Math.min(meta.height, STAGE_HEIGHT - top),
  };
  const piece = await sharp(characterBuffer)
    .extract({
      left: visible.left,
      top: visible.top,
      width: visible.right - visible.left,
      height: visible.bottom - visible.top,
    })
    .toBuffer();

  // Horizontal centre of the character's opaque pixels, for the crop.
  const { data, info } = await sharp(piece).ensureAlpha().extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  let weight = 0;
  for (let y = 0; y < info.height; y += 4) {
    for (let x = 0; x < info.width; x += 4) {
      const a = data[y * info.width + x];
      sum += x * a;
      weight += a;
    }
  }
  const centreX = Math.max(0, left) + (weight ? sum / weight : info.width / 2);

  const image = await sharp(scenery)
    .composite([{ input: piece, left: Math.max(0, left), top: Math.max(0, top) }])
    .toBuffer();
  return { image, width, centreX };
}

async function main() {
  await mkdir(outDir, { recursive: true });
  await mkdir(cacheDir, { recursive: true });
  const css = (await fetchCached(CSS_URL, 'information.pc.css')).toString('utf8');

  const only = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
  const ids = only.length ? only : Object.keys(KR_CLASSES);
  const logo = await logoLayers();

  for (const id of ids) {
    const kr = KR_CLASSES[id];
    if (!kr) throw new Error(`Unknown class "${id}"`);
    const { image, width, centreX } = await composite(kr, layersOf(css, kr));

    // Full stage height, 1.91:1, centred on the character but kept inside the scenery.
    const cropWidth = Math.min(width, Math.round((STAGE_HEIGHT * OG.width) / OG.height));
    const cropLeft = Math.round(Math.min(Math.max(centreX - cropWidth / 2, 0), width - cropWidth));

    const file = join(outDir, `${id}.jpg`);
    // sharp applies resize after composite in one pipeline, so the logo goes on in a second pass.
    const cropped = await sharp(image)
      .extract({ left: cropLeft, top: 0, width: cropWidth, height: STAGE_HEIGHT })
      .resize(OG.width, OG.height)
      .toBuffer();
    await sharp(cropped).composite(logo).jpeg({ quality: 82, mozjpeg: true }).toFile(file);
    console.log(`${id.padEnd(15)} ← ${kr}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
