/**
 * Data for the Tracer showcase (/tracer).
 *
 * Skills, tripods, Ark Passive and Ark Grid come from the KR game data (src/data/kr, built
 * by scripts/build-kr.mjs), in the English of its hand translations
 * (scripts/data/kr-text.en.json). The class icon is still the Sharpshooter's, standing in.
 */
import { resolveSkill, type SkillEntry } from './skills';
import { skillSubtypeOf, type SkillSubtype } from './skillSubtype';
import { tripodImage, type Tripod, type TripodSkill } from './tripods';
import krSkillsData from '../data/kr/skills.en.json';
import krSkillsKoData from '../data/kr/skills.json';
import krTripodsData from '../data/kr/tripods.en.json';
import krArkPassive from '../data/kr/arkpassive.en.json';
import krClassData from '../data/kr/class.en.json';

/** Tracer's LearnClass code in the KR data. */
export const TRACER_CLASS = 513;
const krSkills = (krSkillsData as unknown as { skills: Record<string, SkillEntry> }).skills;
const krTripods = (krTripodsData as unknown as { skills: Record<string, TripodSkill> }).skills;

/** Tracer's class emblem, from the KR site (common/thumb/emblem_hawk_eye_female.png). */
export const TRACER_ICON = '/images/ClassIcons/Gunner/Gunner_Tracer.png';

const MEDIA = '/media/showcase/tracer';

export interface Clip {
  /** Name of the files in public/media/showcase/tracer, e.g. "longbow". */
  name: string;
  webm: string;
  mp4: string;
  small: string;
  poster: string;
  /** Short caption, e.g. "Over Draw". */
  label: string;
}

export function clip(name: string, label = name.replace(/-/g, ' ')): Clip {
  return {
    name,
    label,
    webm: `${MEDIA}/${name}.webm`,
    mp4: `${MEDIA}/${name}.mp4`,
    small: `${MEDIA}/${name}-sm.mp4`,
    poster: `${MEDIA}/${name}.webp`,
  };
}

export const art = {
  keyArt: '/images/tracer/keyart-endcard.webp',
  /** End card of the official trailer before the logo appears: no text but a small copyright line. */
  keyArtBow: '/images/tracer/keyart-bow.webp',
  portraitHooded: '/images/tracer/portrait-hooded.webp',
  portraitBow: '/images/tracer/portrait-bow.webp',
  roadmap: '/images/tracer/roadmap-tracer.png',
};

/** The game's own class and spec descriptions (KR client, translated). */
const krClass = (krClassData as unknown as Record<string, {
  description: string;
  specs: Record<string, { summary: string; identity: string[] }>;
}>)['513'];

export const tracer = {
  name: 'Tracer',
  koreanName: '트레이서',
  epithet: 'Pursuer of the Dawn',
  release: { kr: '2026-12-23' },
  /** The class description from the character creation preview. */
  tagline: krClass.description,
  hyperAwakening: { name: 'Zenith Arrow: Nova', korean: '제니스 애로우: 노바', clip: clip('hyper-awakening-zenith-arrow-nova') },
};

export interface TracerBuild {
  id: string;
  name: string;
  korean: string;
  icon: string;
  /** Accent color, sampled from the engraving icon. */
  accent: string;
  /** The spec's description from the character boost screen. */
  summary: string;
  /** The spec's identity gauge help, one point per line, game colors as HTML. */
  points: string[];
  /** Gameplay clips: the first is the main one. */
  clips: Clip[];
}

export const builds: TracerBuild[] = [
  {
    id: 'celestial-bow',
    name: 'Celestial Bow',
    korean: '셀레스티얼 보우',
    icon: '/images/tracer/engraving-celestial-bow.webp',
    accent: '#e05aa8',
    summary: krClass.specs['celestial-bow'].summary,
    points: krClass.specs['celestial-bow'].identity,
    clips: [
      clip('trailer-bridge-draw', 'Trailer'),
      clip('celestial-bow-over-draw', 'Over Draw'),
      clip('celestial-bow-stacks', 'Focus stacks'),
      clip('celestial-bow-repositioning', 'Repositioning'),
      clip('celestial-bow-burst', 'Burst'),
    ],
  },
  {
    id: 'quasar-protocol',
    name: 'Quasar Protocol',
    korean: '퀘이사 프로토콜',
    icon: '/images/tracer/engraving-quasar-protocol.webp',
    accent: '#5aa8f0',
    summary: krClass.specs['quasar-protocol'].summary,
    points: krClass.specs['quasar-protocol'].identity,
    clips: [
      clip('trailer-quasar-stance', 'Trailer'),
      clip('quasar-photon-arrows', 'Photon Arrows'),
      clip('quasar-shift', 'Quasar Shift'),
    ],
  },
];

/**
 * A segment of a creator's YouTube video, played in an embed (start/end in seconds). Credit
 * stays on the card and links to the full video.
 */
export interface VideoClip {
  youtubeId: string;
  /** Video title as the creator wrote it. */
  title: string;
  creator: string;
  /** Short caption for the clip picker, e.g. "Dummy rotation". */
  label: string;
  start: number;
  end?: number;
}

/** One Ark Grid setup of a spec: "111" is the first Sun, Moon and Star core of the spec. */
export interface GridBuild {
  /** "111", "222" or "333". */
  code: string;
  /** Index into arkGridSets[`tracer/<spec>`]. */
  set: number;
  /** Card title after the code: the Sun core, as on the class pages ("111 Divine Archer"). */
  name: string;
  /** Skill whose icon heads the card. */
  icon: string;
  /** Short subheading on the card: the first sentence of the summary. */
  tagline: string;
  /** Gameplay loop behind the card. */
  tile: Clip;
  /** Open this build when the page loads, instead of the spec's first. */
  default?: boolean;
  /** Details panel: a longer description. */
  overview: string;
  /** Details panel: label → value rows (stats, engravings…). */
  details: { label: string; value: string }[];
  /** Details panel: bullet points. */
  points: string[];
  clips: VideoClip[];
}

// TODO: placeholder details-panel copy and clip timestamps. Replace before publishing.
const FILLER_OVERVIEW =
  'Placeholder overview. A few sentences on how this setup plays: what the cores change, where the damage comes from, and who it suits.';
const FILLER_POINTS = ['Placeholder strength.', 'Placeholder weakness.', 'Placeholder rotation tip.'];
const fillerDetails = (stats: string) => [
  { label: 'Stats', value: stats },
  { label: 'Engravings', value: 'Placeholder' },
];

/** Ark Grid builds per spec id, in set order. Clips are from the creators' YouTube videos. */
export const gridBuilds: Record<string, GridBuild[]> = {
  'celestial-bow': [
    {
      code: '111',
      set: 0,
      name: 'Divine Archer',
      tagline: "Elevate Gungnir to its maximum potential.",
      tile: clip('theory-celestial-111'),
      icon: 'Gungnir',
      overview: FILLER_OVERVIEW,
      details: fillerDetails('Spec / Swift / Prowess'),
      points: FILLER_POINTS,
      clips: [
        { youtubeId: 'rRm8t2SETJ4', title: '【로아】 시선 집중 + 궁니르 ALL - IN 낭만의 여호크 출시', creator: '리연 & LOALAB', label: 'Guide', start: 0, end: 30 },
        { youtubeId: 'PfWVzIgzQ8E', title: '[로스트아크] 트레이서 종합 가이드 (2) - 셀레스티얼 보우 111', creator: '키므디', label: 'Guide', start: 0, end: 30 },
        { youtubeId: '--xC5YbSt2k', title: '로아 트레이서 111 셀레스티얼 보우 배율 1.47 허수(기록용)', creator: 'Kier', label: 'Dummy rotation', start: 0, end: 30 },
      ],
    },
    {
      code: '222',
      set: 1,
      name: 'Street Huntress',
      tagline: "Spam Crossbow skills to empower your Holding skills.",
      tile: clip('theory-celestial-222'),
      icon: 'Tri-Vector',
      overview: FILLER_OVERVIEW,
      details: fillerDetails('Placeholder'),
      points: FILLER_POINTS,
      clips: [
        // 키므디's 222 guide: from the rotation demo
        { youtubeId: 'ewflR2k31_8', title: '[로스트아크] 트레이서 종합 가이드 (3) - 셀레스티얼 보우 222', creator: '키므디', label: 'Guide', start: 483, end: 636 },
      ],
    },
    {
      code: '333',
      set: 2,
      name: 'Nameless Archer',
      tagline: "Constantly reset Fusillade's cooldown with Chasing Bolt.",
      tile: clip('theory-celestial-333'),
      icon: 'Fusillade',
      overview: FILLER_OVERVIEW,
      details: fillerDetails('Spec / Swift'),
      points: FILLER_POINTS,
      clips: [
        { youtubeId: '2npqaFufx48', title: '로스트아크 셀레스티얼 아크그리드 333 특신 ver1.1', creator: 'jamai', label: 'Spec / Swift', start: 0, end: 30 },
        { youtubeId: 'cSSl6PI5kgs', title: '20261224 333 특기 셀레 딜사이클', creator: 'Bora', label: 'Spec / Prowess', start: 0, end: 30 },
        { youtubeId: 'r-BZRQNOdGg', title: '[로스트아크] 셀레스티얼 333 특신 트레이서 세르카 노말 솔플 테스트', creator: 'Leia', label: 'Serka solo', start: 0, end: 30 },
      ],
    },
  ],
  'quasar-protocol': [
    {
      code: '111',
      set: 0,
      name: 'Photon Acceleration',
      tagline: "Rapidly chain together Quasar skills while in form.",
      tile: clip('theory-quasar-111'),
      icon: 'Quasar: Chasing Glow',
      overview: FILLER_OVERVIEW,
      details: fillerDetails('Crit / Swift / Prowess'),
      points: FILLER_POINTS,
      clips: [
        { youtubeId: 'bYpVpTnrGi4', title: '111 퀘이사 세르카', creator: '이순대', label: 'Serka', start: 0, end: 30 },
        { youtubeId: '3c6FPAgTLrw', title: '111 퀘이사 허수배율 1.4', creator: '이순대', label: 'Dummy rotation', start: 0, end: 30 },
        { youtubeId: 'VL4-Lw3IT6I', title: '1st Tracer Quasar 111, 222 Guide Video', creator: '디멕벌레', label: 'Guide', start: 0, end: 30 },
      ],
    },
    {
      code: '222',
      set: 1,
      name: 'Photon Repeater',
      tagline: "Unleash a torrent of basic attacks while in form. Ranged Asura Breaker.",
      tile: clip('theory-quasar-222'),
      default: true,
      icon: 'Quasar: Basic Attack',
      overview: FILLER_OVERVIEW,
      details: fillerDetails('Placeholder'),
      points: FILLER_POINTS,
      clips: [
        { youtubeId: '_obiU2pPblo', title: '[로스트아크] 트레이서 종합 가이드 (1) - 퀘이사 프로토콜 222', creator: '키므디', label: 'Guide', start: 0, end: 30 },
        { youtubeId: '4fMnM7yCNvc', title: '222퀘이사 허수아비 1사이클', creator: '김밥', label: 'Dummy rotation', start: 0, end: 30 },
        // 1-minute Trixion run, 1.5 multiplier per the poster (Inven #371)
        { youtubeId: 'Pz8Kjawhybs', title: '퀘이사 222 치는 방법', creator: '헤스티온', label: '1-min Trixion', start: 0, end: 61 },
      ],
    },
    {
      code: '333',
      set: 2,
      name: 'Aurora Archer',
      tagline: "Quasar skills stack up to empower Stellar Trace.",
      tile: clip('theory-quasar-333'),
      icon: 'Stellar Trace',
      overview: FILLER_OVERVIEW,
      details: fillerDetails('Placeholder'),
      points: FILLER_POINTS,
      clips: [
        { youtubeId: 'w9MX0tvfy9o', title: '트레 퀘이사 333', creator: '녹뚜', label: 'Rotation', start: 0, end: 30 },
      ],
    },
  ],
};

/** Skill id → gameplay clip shown in the skill window. */
const SKILL_VIDEOS: Record<string, string> = {
  2051550: 'hyper-awakening-zenith-arrow-nova', // Zenith Arrow: Nova
};

export interface WindowTripod {
  name: string;
  image: string;
  effect: string;
}

export interface WindowSkill {
  id: string;
  name: string;
  icon: string;
  cooldown: number;
  maxLevel: number;
  /** Skill menu group: regular skills, hyper awakening techniques, awakenings, or the
   *  skills one spec (Ark Passive) brings: the build id. */
  kind: 'normal' | 'technique' | 'awakening' | 'celestial-bow' | 'quasar-protocol';
  /** In-game skill type, e.g. [Longbow Skill]; absent when the skill has none. */
  subtype?: SkillSubtype;
  /** Effect text at max level, game colors as HTML. */
  description: string;
  /** The Quasar Bow skill this one turns into in Quasar Stance, by name. */
  quasarForm?: string;
  /** The skill this one turns into in a mode, e.g. Guardian Knight's Incarnation Mode. */
  becomes?: { name: string; mode: string };
  /** The skill this one stands in for in a mode (the other side of `becomes`). */
  replaces?: { name: string; mode: string };
  /** Id of the skill this one commands (Summoner's "Pauru - Flame Breath" → Pauru). Shown
   *  next to that skill's tile instead of on its own. */
  commandOf?: string;
  /** Ark Grid cores (Ancient) whose effects name this skill, e.g. Lightning Torrent for
   *  Lightning Bolt. */
  cores?: { id: string; name: string }[];
  /** Tiers 1–3, each a list of options. Empty for skills without tripods. */
  tiers: WindowTripod[][];
  video?: Clip;
}

/** Tracer's IdentityCategory codes: longbow and crossbow skills are in the skill menu. */
const LONGBOW = 81;
const CROSSBOW = 82;

/**
 * Skills that belong to one spec, in display order. Gungnir is the Celestial Bow skill
 * (its Over Draw and Target Obsession nodes change it; Quasar Protocol turns its key into
 * Quasar Shift). Quasar Protocol's skills are its stance: Shift and Revert, the Quasar
 * Basic Attack and the Quasar Bow skills that replace the crossbow skills.
 */
const SPEC_LIST: [string, 'celestial-bow' | 'quasar-protocol'][] = [
  ['2051400', 'celestial-bow'], // Gungnir
  ['2051410', 'quasar-protocol'], // Quasar Shift
  ['2051411', 'quasar-protocol'], // Quasar Revert
  ['2051011', 'quasar-protocol'], // Quasar: Basic Attack
  ['2051420', 'quasar-protocol'], // Quasar: Resonance Hole
  ['2051430', 'quasar-protocol'], // Quasar: Divide Storm
  ['2051440', 'quasar-protocol'], // Quasar: Impact Spiral
  ['2051450', 'quasar-protocol'], // Quasar: Chasing Glow
];
const SPEC_SKILLS = Object.fromEntries(SPEC_LIST);
// (an array, because object keys that look like numbers are listed in ascending order)
const SPEC_ORDER = SPEC_LIST.map(([id]) => id);

function kindOf(id: string, skill: SkillEntry): WindowSkill['kind'] | undefined {
  if (SPEC_SKILLS[id]) return SPEC_SKILLS[id];
  if (skill.cooldown === 300) return 'awakening';
  if (skill.subtype !== LONGBOW && skill.subtype !== CROSSBOW) return undefined;
  if (skill.maxLevel > 1) return 'normal';
  // Level-1 skills with a long cooldown are hyper awakening techniques.
  return skill.cooldown >= 40 ? 'technique' : undefined;
}

/** The skills of the in-game skill menu, in game order, then each spec's skills, with tripods. */
export function windowSkills(): WindowSkill[] {
  const seen = new Set<string>();
  const list: WindowSkill[] = [];
  for (const [id, skill] of Object.entries(krSkills)) {
    if (skill.class !== TRACER_CLASS || seen.has(skill.name)) continue;
    const kind = kindOf(id, skill);
    if (!kind) continue;
    seen.add(skill.name);
    const tripods = krTripods[id];
    const tiers = tripods
      ? ['1', '2', '3'].map((tier) =>
          (tripods.tiers[tier] ?? []).map((tripod: Tripod) => ({
            name: tripod.name,
            image: tripodImage(tripod),
            effect: tripod.effect,
          }))
        )
      : [];
    const video = SKILL_VIDEOS[id];
    list.push({
      id,
      name: skill.name,
      icon: skill.cdn,
      cooldown: skill.cooldown,
      maxLevel: skill.maxLevel,
      kind,
      subtype: skillSubtypeOf(skill.class, skill.subtype, skill.name),
      description: skill.levels[skill.levels.length - 1] ?? '',
      tiers,
      video: video ? clip(video) : undefined,
    });
  }
  // "퀘이사 스탠스 진입 시 <skill>이(가) 해당 스킬로 변경됩니다": on entering Quasar Stance,
  // <skill> changes into this one. Read from the Korean text so a translation can't break it.
  const ko = (krSkillsKoData as unknown as { skills: Record<string, SkillEntry> }).skills;
  const koToId = new Map(Object.entries(ko).filter(([, s]) => s.class === TRACER_CLASS).map(([id, s]) => [s.name, id]));
  for (const skill of list) {
    const text = (ko[skill.id]?.levels.at(-1) ?? '').replace(/<[^>]+>/g, '');
    const from = text.match(/퀘이사 스탠스 진입 시 (.+?)[이가] 해당 스킬로 변경/)?.[1];
    const base = from && list.find((s) => s.id === koToId.get(from));
    if (base) base.quasarForm = skill.name;
  }

  const menu = list.filter((skill) => !SPEC_SKILLS[skill.id]);
  const spec = SPEC_ORDER.map((id) => list.find((skill) => skill.id === id)).filter((s): s is WindowSkill => !!s);
  return [...menu, ...spec];
}

/**
 * Tracer's skill names, for linking them in descriptions. Names a global skill also has
 * (Stand Up, Multishot) are left out: a chip resolves names, and those resolve to the
 * global skill.
 */
export const tracerSkillNames: string[] = (() => {
  const own = Object.values(krSkills).filter((skill) => skill.class === TRACER_CLASS).map((skill) => skill.name);
  return [...new Set(own)].filter((name) => resolveSkill(name).skill?.class === TRACER_CLASS);
})();

/** Ark Passive spec description, keyed by build id: the game's own text for each spec. */
export const passiveSummary: Record<string, string> = Object.fromEntries(
  Object.entries((krArkPassive as unknown as { specs: Record<string, { description: string }> }).specs).map(
    ([id, spec]) => [id.split('/')[1], spec.description.replace(/\s*\n\s*/g, ' ')]
  )
);

/** Tracer for ArkSpecCores, which lists the content collections' classes. */
export const arkGridClass = {
  id: 'tracer',
  title: tracer.name,
  icon: TRACER_ICON.replace(/^\/images\//, ''),
  specs: builds.map((build) => ({ id: `tracer/${build.id}`, label: build.name })),
};
