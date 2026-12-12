/** A section or sub-section of a build, as recorded by `src/lib/build-ids-plugin.mjs`. */
export interface BuildSection {
  /** Id as written in the build file, e.g. "skills". */
  id: string;
  title: string;
  /** Heading level: 2 for `<Section>`, 3–6 for `<Sub>` by nesting depth. */
  level: number;
}

/** One entry of the table of contents: a build and its sections. */
export interface BuildContents {
  id: string;
  label: string;
  sections: { title: string; href: string; level: number }[];
}

/**
 * Separator between the build id and a section id. Must match the value in
 * `src/lib/build-ids-plugin.mjs`, which prefixes every <Section id> in build files.
 */
export const BUILD_SCOPE_SEPARATOR = '--';

/** Last path segment of a content id: "souleater/full-moon/333-possession" → "333-possession". */
export function leafIdOf(entry: { id: string }): string {
  return entry.id.split('/').pop() ?? entry.id;
}

/** Anchor of one section inside one build. */
export function scopedSectionId(buildId: string, sectionId: string): string {
  return `${buildId}${BUILD_SCOPE_SEPARATOR}${sectionId}`;
}

export function buildContents(buildId: string, label: string, sections: BuildSection[]): BuildContents {
  return {
    id: buildId,
    label,
    sections: sections.map((section) => ({
      title: section.title,
      href: `#${scopedSectionId(buildId, section.id)}`,
      level: section.level,
    })),
  };
}

/** Link to a spec page that preselects one build. */
export function buildHref(specHref: string, buildId: string): string {
  return `${specHref}?build=${encodeURIComponent(buildId)}`;
}

interface RecommendableBuild {
  id: string;
  data: { order: number };
}

/** The spec's recommended build: `defaultBuild` when it exists, else the first build by order. */
export function recommendedBuild<T extends RecommendableBuild>(
  spec: { data: { defaultBuild?: string } },
  specBuilds: T[],
): T | undefined {
  const sorted = [...specBuilds].sort((a, b) => a.data.order - b.data.order);
  return sorted.find((build) => leafIdOf(build) === spec.data.defaultBuild) ?? sorted[0];
}
