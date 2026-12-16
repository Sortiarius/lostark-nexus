/**
 * Fills `showcase.signatureSkills` of each build from its DPS Distribution: the
 * four skills with the largest share. Builds that already list skills are left
 * alone, so the lists can be edited by hand afterwards.
 *
 *   npm run data:signature-skills            writes the files
 *   npm run data:signature-skills -- --dry   only prints what it would write
 */
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const COUNT = 4;
const root = path.resolve(import.meta.dirname, '..');
const dry = process.argv.includes('--dry');
const { skills } = JSON.parse(readFileSync(path.join(root, 'src/data/skills.json'), 'utf8'));
const known = new Set(Object.values(skills).map((skill) => skill.name));

/** Entries of the `data={[…]}` list of the first <DpsDistribution>. */
function distribution(body) {
  const block = body.match(/<DpsDistribution[\s\S]*?data=\{\[([\s\S]*?)\]\}/);
  if (!block) return [];
  return [...block[1].matchAll(/\{([^{}]*)\}/g)].flatMap(([, entry]) => {
    const label = entry.match(/label:\s*(['"])(.*?)\1/)?.[2];
    const value = Number(entry.match(/value:\s*([\d.]+)/)?.[1]);
    return label && Number.isFinite(value) ? [{ label, value }] : [];
  });
}

const quote = (name) => JSON.stringify(name);

for (const file of globSync('src/content/builds/**/*.mdx', { cwd: root }).sort()) {
  const full = path.join(root, file);
  const text = readFileSync(full, 'utf8');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) continue;
  const front = match[1];
  if (/^\s+signatureSkills:/m.test(front)) {
    console.log(`kept     ${file}`);
    continue;
  }
  const entries = distribution(text.slice(match[0].length));
  if (!entries.length) continue;

  // Only real skills: "Other", bleeds and similar have no skill of that name.
  const picked = entries
    .filter((entry) => known.has(entry.label))
    .sort((a, b) => b.value - a.value)
    .slice(0, COUNT)
    .map((entry) => entry.label);
  const skipped = entries.filter((entry) => !known.has(entry.label)).map((entry) => entry.label);
  const line = `  signatureSkills: [${picked.map(quote).join(', ')}]`;

  const lines = front.split(/\r?\n/);
  const at = lines.findIndex((item) => /^showcase:\s*$/.test(item));
  if (at >= 0) lines.splice(at + 1, 0, line);
  else lines.push('showcase:', line);
  const next = `---${eol}${lines.join(eol)}${eol}---` + text.slice(match[0].length);

  console.log(`${dry ? 'would add' : 'added   '} ${file}: ${picked.join(', ')}${skipped.length ? `  (not skills: ${skipped.join(', ')})` : ''}`);
  if (!dry) writeFileSync(full, next);
}
