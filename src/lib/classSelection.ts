/** Data for the class selection quiz (`/class-selection/`): every spec with a `playstyle` block. */
import { getCollection } from 'astro:content';
import balance from '../data/class-quiz/balance.json';
import dps from '../data/class-quiz/dps.json';
import support from '../data/class-quiz/support.json';
import type { Quiz, QuizMode, QuizRole, QuizSpec } from './classQuiz';
import { getShowcaseGroups } from './showcase';
import { defaultVideo } from './showcase/client';

/** What a result card shows about a spec. */
export interface QuizCard {
  title: string;
  label: string;
  icon?: string;
  emblem: string;
  accent: string;
  art?: string;
  /** Where the face is in the artwork, as CSS percentages. */
  focus: string;
  /** Base URL of the showcase clip, without extension. */
  video?: string;
  identity: string;
  drawback: string;
  /** Reasons to show instead of the ones worked out from the scores. */
  strengths?: string[];
  /** Best page to read next: our guide, else the older guide, else the class showcase. */
  link: { href: string; label: string; external: boolean; /** Small line above the label. */ kicker?: string };
}

export interface QuizData {
  /** Finished quizzes. The dev server also has the unfinished ones, so they can be tried out. */
  quizzes: Partial<Record<QuizRole, Quiz>>;
  balance: Record<QuizRole, Record<QuizMode, Record<string, number>>>;
  specs: Record<string, QuizSpec>;
  cards: Record<string, QuizCard>;
}

/** Description and signature skills of a spec, as the class showcase shows them. */
export interface QuizFacts {
  tagline?: string;
  skills: string[];
}

export async function getQuizData(): Promise<{ data: QuizData; facts: Record<string, QuizFacts> }> {
  const [entries, groups] = await Promise.all([getCollection('specs'), getShowcaseGroups()]);
  const classes = groups.flatMap((group) => group.classes);
  const specs: QuizData['specs'] = {};
  const cards: QuizData['cards'] = {};
  const facts: Record<string, QuizFacts> = {};

  for (const { id, data } of entries) {
    if (!data.playstyle) continue;
    const cls = classes.find((c) => c.id === data.class);
    const spec = cls?.specs.find((s) => `${cls.id}/${s.id}` === id);
    if (!cls || !spec) throw new Error(`Class quiz: no showcase entry for spec "${id}"`);

    const build = spec.builds.find((b) => b.recommended);
    facts[id] = { tagline: spec.tagline, skills: build?.skills.length ? build.skills : spec.skills };
    const { identity, drawback, movementSkills, protection, confidence, strengths, ...scores } = data.playstyle;
    specs[id] = { ...scores, role: data.support ? 'support' : 'dps' };
    const link = spec.href
      ? { href: spec.href, label: 'Read the Guide', external: false }
      : cls.externalGuide
        ? { href: cls.externalGuide.url, label: cls.externalGuide.source, external: true, kicker: 'Older guide on' }
        : { href: `/?class=${cls.id}&spec=${spec.id}`, label: 'See the Class', external: false };
    cards[id] = {
      title: cls.title,
      label: spec.label,
      icon: spec.icon,
      emblem: cls.emblem,
      accent: cls.accent,
      art: cls.art,
      focus: `${Math.round(cls.focus.x * 100)}% ${Math.round(cls.focus.y * 100)}%`,
      video: defaultVideo(spec),
      identity,
      drawback,
      strengths,
      link,
    };
  }

  const quizzes = Object.fromEntries(
    ([dps, support] as unknown as Quiz[]).filter((quiz) => import.meta.env.DEV || !quiz.incomplete).map((quiz) => [quiz.role, quiz]),
  );
  return { data: { quizzes, balance, specs, cards }, facts };
}
