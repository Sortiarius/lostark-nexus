/** Scoring for the class selection quiz. Runs in the browser and in scripts/check-class-quiz.mjs. */

export type QuizMode = 'short' | 'deep';
export type QuizRole = 'dps' | 'support';
type Want = number | string;

export interface QuizAnswer {
  text: string;
  /** Playstyle values this answer looks for. */
  wants: Record<string, Want>;
  /** Specs this answer describes directly. Used for supports, whose scores are close together. */
  specs?: string[];
}

export interface QuizQuestion {
  id: string;
  /** "short" questions are asked in both modes, "deep" ones only in the deep quiz. */
  mode: QuizMode;
  prompt: string;
  answers: QuizAnswer[];
}

/** One file in src/data/class-quiz. Damage dealers and supports have separate quizzes. */
export interface Quiz {
  role: QuizRole;
  /** Hides the quiz until its questions are finished. */
  incomplete: boolean;
  questions: QuizQuestion[];
}

/** The playstyle block of a spec. Extra keys are ignored. */
export type QuizSpec = Record<string, unknown>;

export interface QuizResult {
  id: string;
  /** Standard deviations above what random answers would give this spec. */
  score: number;
  /** Playstyle fields that helped most, best first. */
  reasons: string[];
}

const RANGES = ['melee', 'short', 'medium', 'long'];

const WEIGHTS: Record<string, number> = {
  style: 1.2, range: 1.5, burst: 1.25, hitWeight: 1, focus: 1, pace: 1, rotation: 0.75, complexity: 1,
  difficulty: 1, staggerBurst: 0.75, staggerConsistent: 0.75, destruction: 0.75, mobility: 1, toughness: 1.25,
  fantasy: 1, form: 0.75,
};
const SPEC_WEIGHT = 1.5;
/** Extra credit when an answer asks for an extreme and the spec has it, so defining traits are not averaged away. */
const EXTREME_BONUS = 0.5;

/** How well a spec fits one wanted value, from 0 to 1 (1.5 for a shared extreme). */
function fit(field: string, want: Want, spec: QuizSpec): number {
  const has = spec[field];
  if (field === 'range') return 1 - Math.abs(RANGES.indexOf(String(has)) - RANGES.indexOf(String(want))) / 3;
  if (typeof want === 'string') return has === want ? 1 : 0;
  if (typeof has !== 'number') return 0;
  const extreme = has === want && (want === 1 || want === 5) ? EXTREME_BONUS : 0;
  return 1 - Math.abs(has - want) / 4 + extreme;
}

function answerParts(answer: QuizAnswer, id: string, spec: QuizSpec): [string, number][] {
  const parts: [string, number][] = Object.entries(answer.wants)
    .filter(([field]) => spec[field] !== undefined)
    .map(([field, want]) => [field, (WEIGHTS[field] ?? 1) * fit(field, want, spec)]);
  if (answer.specs) parts.push(['identity', answer.specs.includes(id) ? SPEC_WEIGHT : 0]);
  return parts;
}

const total = (parts: [string, number][]) => parts.reduce((sum, [, value]) => sum + value, 0);

export function questionsFor(quiz: Quiz, mode: QuizMode): QuizQuestion[] {
  return quiz.questions.filter((q) => mode === 'deep' || q.mode === 'short');
}

/** The specs a quiz can recommend. */
export function specsFor(specs: Record<string, QuizSpec>, role: QuizRole): Record<string, QuizSpec> {
  return Object.fromEntries(Object.entries(specs).filter(([, spec]) => (spec.role === 'support') === (role === 'support')));
}

/** Per spec: how much each answer gains it, compared with that question's average, and the spread of random answers. */
export function scoreTable(questions: QuizQuestion[], specs: Record<string, QuizSpec>) {
  return Object.entries(specs).map(([id, spec]) => {
    let variance = 0;
    const gains = questions.map((question) => {
      const totals = question.answers.map((answer) => total(answerParts(answer, id, spec)));
      const mean = totals.reduce((sum, value) => sum + value, 0) / totals.length;
      variance += totals.reduce((sum, value) => sum + (value - mean) ** 2, 0) / totals.length;
      return totals.map((value) => value - mean);
    });
    return { id, gains, spread: Math.sqrt(variance) || 1 };
  });
}

/**
 * Ranks the given specs. `picks` maps question ids to answer indexes; unanswered questions are skipped.
 * Each spec is compared with its own average over all possible answers, so all-rounders are not favored.
 * `balance` (from balance.json) is subtracted so that specs with no close neighbors don't win too often.
 */
export function rankSpecs(
  questions: QuizQuestion[],
  picks: Record<string, number>,
  specs: Record<string, QuizSpec>,
  balance: Record<string, number> = {},
): QuizResult[] {
  const answered = questions.filter((q) => q.answers[picks[q.id]]);
  return scoreTable(answered, specs)
    .map(({ id, gains, spread }) => {
      const score = answered.reduce((sum, q, index) => sum + gains[index][picks[q.id]], 0) / spread - (balance[id] ?? 0);
      const helped: Record<string, number> = {};
      for (const question of answered) {
        for (const [field, value] of answerParts(question.answers[picks[question.id]], id, specs[id])) {
          helped[field] = (helped[field] ?? 0) + value - (WEIGHTS[field] ?? 1) / 2;
        }
      }
      const reasons = Object.entries(helped).filter(([, gain]) => gain > 0).sort((a, b) => b[1] - a[1]).map(([field]) => field);
      return { id, score, reasons };
    })
    .sort((a, b) => b.score - a.score);
}

/** How much each score counts when comparing two specs. Style and range are added on top. */
const SIMILARITY_WEIGHTS: Record<string, number> = {
  burst: 1.5, hitWeight: 1, focus: 0.75, pace: 1, complexity: 1, difficulty: 1, staggerBurst: 0.4, staggerConsistent: 0.4,
  destruction: 0.5, mobility: 1, toughness: 1,
};

/** How alike two specs play, from 0 to 1. */
export function similarity(a: QuizSpec, b: QuizSpec): number {
  let sum = a.style === b.style ? 0 : 2;
  sum += 3 * ((RANGES.indexOf(String(a.range)) - RANGES.indexOf(String(b.range))) / 3) ** 2;
  let weights = 5;
  for (const [field, weight] of Object.entries(SIMILARITY_WEIGHTS)) {
    const x = a[field];
    const y = b[field];
    if (typeof x !== 'number' || typeof y !== 'number') continue;
    sum += weight * ((x - y) / 4) ** 2;
    weights += weight;
  }
  return 1 - Math.sqrt(sum / weights);
}

const classOf = (id: string) => id.split('/')[0];
/** How many classes the results show besides the wild card. */
const MATCHES = 6;
/** The wild card is picked from this many of the best results. */
const WILD_CARD_POOL = 16;

/** The best results from different classes, and a wild card: a good result that plays least like the best one. */
export function pickMatches(results: QuizResult[], specs: Record<string, QuizSpec>): { matches: QuizResult[]; wildCard?: QuizResult } {
  const onePerClass = results.filter((result, i) => results.findIndex((other) => classOf(other.id) === classOf(result.id)) === i);
  const matches = onePerClass.slice(0, MATCHES);
  const unlike = (result: QuizResult) => similarity(specs[matches[0].id], specs[result.id]);
  const pool = results.slice(0, WILD_CARD_POOL).filter((result) => result.score > 0 && onePerClass.indexOf(result) >= MATCHES);
  return { matches, wildCard: pool.sort((a, b) => unlike(a) - unlike(b))[0] };
}

/** Corners of the result chart, clockwise from the top. Each shows one score, or the average of several. */
const PROFILE_AXES: Record<QuizRole, [label: string, fields: string[]][]> = {
  dps: [
    ['Burst', ['burst']],
    ['Speed', ['pace']],
    ['Mobility', ['mobility']],
    ['Difficulty', ['difficulty']],
    ['Toughness', ['toughness']],
    ['Stagger', ['staggerBurst', 'staggerConsistent']],
  ],
  // Compares the four supports with each other. They have no damage or difficulty scores.
  support: [
    ['Toughness', ['toughness']],
    ['Mobility', ['mobility']],
    ['Destruction', ['destruction']],
    ['Busyness', ['complexity']],
    ['Stagger', ['staggerBurst', 'staggerConsistent']],
  ],
};

/** A spec's scores (1-5) for the result chart. */
export function profile(role: QuizRole, spec: QuizSpec): { label: string; value: number }[] {
  return PROFILE_AXES[role].map(([label, fields]) => ({
    label,
    value: fields.reduce((sum, field) => sum + Number(spec[field] ?? 1), 0) / fields.length,
  }));
}

/**
 * What the player's answers asked for, on the same corners as `profile`. Answers that describe a spec (supports) count
 * as that spec's scores, others as the values they want. No value: none of the answers said anything about that corner.
 */
export function playerProfile(
  role: QuizRole,
  questions: QuizQuestion[],
  picks: Record<string, number>,
  specs: Record<string, QuizSpec>,
): { label: string; value?: number }[] {
  const answers = questions.flatMap((q) => q.answers[picks[q.id]] ?? []);
  return PROFILE_AXES[role].map(([label, fields]) => {
    const values = answers.flatMap((answer) =>
      (answer.specs?.map((id) => specs[id]) ?? [answer.wants]).flatMap((source) =>
        fields.map((field) => source[field]).filter((value) => typeof value === 'number'),
      ),
    );
    return { label, value: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : undefined };
  });
}

type Phrases = Record<string, string> | [low: string | null, middle: string | null, high: string | null];

/** Short descriptions of a spec's values, shown as reasons. Null: not worth mentioning. */
const PHRASES: Record<string, Phrases> = {
  style: { back: 'Strikes from behind the boss', front: 'Fights the boss head-on', hitMaster: 'Attacks from any side' },
  range: { melee: 'Fights up close', short: 'Stays a step or two from the boss', medium: 'Fights from a comfortable distance', long: 'Fights from far away' },
  rotation: { cycle: 'A set routine to perfect', flexible: 'Free to use whatever is ready' },
  fantasy: { heavy: 'Big, heavy weapons', blades: 'Fights with blades', fists: 'Fights with fists and feet', guns: 'Fights with ranged weapons', magic: 'Fights with magic' },
  form: { transform: 'Powers up in the middle of a fight', swap: 'Swaps weapons or stances', none: '' },
  burst: ['Steady damage from start to finish', 'Steady damage with a few big moments', 'Damage in big bursts'],
  hitWeight: ['A flurry of small hits', 'A mix of big and small hits', 'Enormous single hits'],
  focus: ['Uses its whole skill bar', 'Built around a few key skills', 'Built around one star skill'],
  pace: ['Slow, deliberate casts', 'A comfortable pace', 'Fast, busy hands'],
  complexity: ['Simple to pick up', 'Some depth, without the homework', 'A deep kit with a lot to manage'],
  difficulty: ['Forgives mistakes', 'A fair challenge', 'Hard to master, and worth the practice'],
  staggerBurst: [null, 'Pulls its weight in stagger checks', 'Great at stagger checks'],
  staggerConsistent: [null, null, 'Wears the boss down with constant stagger'],
  destruction: [null, 'Helps break the boss\'s armor', 'Tears through the boss\'s armor'],
  mobility: ['Holds its ground', 'Mobile enough to stay out of trouble', 'Very mobile'],
  toughness: [null, 'Can take a hit or two', 'Shrugs off hits'],
};

export function describe(field: string, spec: QuizSpec): string | undefined {
  const phrases = PHRASES[field];
  const value = spec[field];
  if (!phrases) return undefined;
  if (!Array.isArray(phrases)) return phrases[String(value)] || undefined;
  if (typeof value !== 'number') return undefined;
  return phrases[value <= 2 ? 0 : value === 3 ? 1 : 2] ?? undefined;
}
