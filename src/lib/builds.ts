/** A section or sub-section of a build, as recorded by `src/lib/build-ids-plugin.mjs`. */
export interface BuildSection {
  /** Id as written in the build file, e.g. "skills". */
  id: string;
  title: string;
  /** Heading level: 2 for `<Section>`, 3–6 for `<Sub>` by nesting depth. */
  level: number;
  /** `icon` prop of the section (see `src/lib/headingIcon.ts`), or false for no icon. */
  icon?: string | false;
}

/** One entry of the table of contents: a build and its sections. */
export interface BuildContents {
  id: string;
  label: string;
  /** Icon URL for the build's card in the side nav. */
  icon?: string;
  sections: (BuildSection & { href: string })[];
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

export function buildContents(
  buildId: string,
  label: string,
  sections: BuildSection[],
  icon?: string,
): BuildContents {
  return {
    id: buildId,
    label,
    icon,
    sections: sections.map((section) => ({
      id: section.id,
      title: section.title,
      href: `#${scopedSectionId(buildId, section.id)}`,
      level: section.level,
      icon: section.icon,
    })),
  };
}

/**
 * Section of another build to show in place of `currentId`: the one with the same
 * id, else the nearest enclosing section that exists there. Undefined when neither does.
 */
export function equivalentSectionId(
  sections: Pick<BuildSection, 'id' | 'level'>[],
  currentId: string,
  targetIds: string[],
): string | undefined {
  const index = sections.findIndex((section) => section.id === currentId);
  let level = Infinity;
  for (let i = index; i >= 0; i--) {
    const section = sections[i];
    if (section.level >= level) continue;
    if (targetIds.includes(section.id)) return section.id;
    level = section.level;
  }
  return undefined;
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
