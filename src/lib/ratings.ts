export type RatingKey = 'difficulty' | 'ceiling' | 'popularity';

/** Ratings 0–10 from a build's frontmatter. Each one is optional. */
export type Ratings = Partial<Record<RatingKey, number>>;

export const RATINGS: { key: RatingKey; label: string }[] = [
  { key: 'difficulty', label: 'Difficulty' },
  { key: 'ceiling', label: 'Ceiling' },
  { key: 'popularity', label: 'Popularity' },
];

/** Bar colors by rating: gray at 0, then green, blue, purple and red at 10. */
const RATING_STOPS: [number, [number, number, number]][] = [
  [0, [122, 125, 148]],
  [2.5, [76, 175, 80]],
  [5, [61, 139, 255]],
  [7.5, [155, 89, 208]],
  [10, [229, 57, 53]],
];

export function ratingColor(value: number): string {
  for (let i = 1; i < RATING_STOPS.length; i++) {
    const [end, to] = RATING_STOPS[i];
    const [start, from] = RATING_STOPS[i - 1];
    if (value <= end) {
      const t = (value - start) / (end - start);
      const [r, g, b] = from.map((c, j) => Math.round(c + (to[j] - c) * t));
      return `rgb(${r}, ${g}, ${b})`;
    }
  }
  return `rgb(${RATING_STOPS[RATING_STOPS.length - 1][1].join(', ')})`;
}

/** The ratings that are set, in display order. */
export function ratedRows(ratings?: Ratings): { key: RatingKey; label: string; value: number }[] {
  return RATINGS.flatMap(({ key, label }) => {
    const value = ratings?.[key];
    return value === undefined ? [] : [{ key, label, value }];
  });
}

export function hasRatings(ratings?: Ratings): boolean {
  return ratedRows(ratings).length > 0;
}
