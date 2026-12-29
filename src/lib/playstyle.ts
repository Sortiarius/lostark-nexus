import { z } from 'astro/zod';

const score = z.number().int().min(1).max(5);

/** How a spec feels to play, used by the class selection quiz. Scales are defined in docs/class-playstyles.md. */
export const playstyleSchema = z.object({
  /** Where the spec wants to hit the boss from. Supports use "none". */
  style: z.enum(['front', 'back', 'hitMaster', 'none']),
  range: z.enum(['melee', 'short', 'medium', 'long']),
  rotation: z.enum(['flexible', 'cycle']),
  /** What the class fights with. "guns" includes bows and cannons. */
  fantasy: z.enum(['heavy', 'blades', 'fists', 'guns', 'magic']),
  /** Whether the spec changes into a stronger form or mode, or swaps weapons or stances. */
  form: z.enum(['transform', 'swap', 'none']),
  /** Damage scores. Left out for supports. */
  burst: score.optional(),
  hitWeight: score.optional(),
  focus: score.optional(),
  pace: score,
  complexity: score,
  /** From the tier list difficulty (0-10), so supports have none. */
  difficulty: score.optional(),
  /** Stagger dealt in one short window, such as a stagger check. */
  staggerBurst: score,
  /** Stagger dealt per minute over a whole fight. */
  staggerConsistent: score,
  destruction: score,
  mobility: score,
  /** How well the spec survives hits: base health and defense, plus regular shields, damage reduction or push immunity. */
  toughness: score,
  /** What the toughness score was adjusted for, if anything. */
  protection: z.string().optional(),
  movementSkills: z.array(z.string()).default([]),
  /** One-line hook and one honest downside, shown with quiz results. */
  identity: z.string(),
  drawback: z.string(),
  /** Shown as the reasons in quiz results instead of the scores. For supports, which the scores hardly tell apart. */
  strengths: z.array(z.string()).optional(),
  confidence: z.enum(['low', 'medium', 'high']),
});

export type Playstyle = z.infer<typeof playstyleSchema>;
