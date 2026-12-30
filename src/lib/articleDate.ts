/** UTC calendar date, so the output does not depend on the build machine's time zone. */
export function formatArticleDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Today, as guides write it in `lastUpdated`: "December 6, 2026". */
export const today = (): string => new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
