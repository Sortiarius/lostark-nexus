/**
 * Data for the class showcase on the home page (`/`). Unlike the guide pages, the
 * showcase lists every class, including those marked `incomplete`; those only
 * lose their links, so nothing points at a page that is not published.
 */
import { getCollection } from 'astro:content';
import classRedirects from '../data/redirects/classes.json';
import { baseClasses } from './baseClasses';
import { buildHref, leafIdOf, recommendedBuild } from './builds';
import { isPublished } from './published';
import type { Ratings } from './ratings';
import { plainText } from './richText';
import { img, skillIcon } from './skills';
import { arkPassiveIconSrc } from './specIcon';
import { classHasRoles, roleOf, type SpecRole } from './specRoles';

export interface ShowcaseBuild {
  id: string;
  label: string;
  summary?: string;
  /** Ark Grid cores, the build's `cores` field. */
  cores?: (string | string[])[];
  icon?: string;
  ratings?: Ratings;
  recommended: boolean;
  href: string;
  /** Base URL of the clip, without extension. Falls back to the spec's clip. */
  video?: string;
  /** Signature skills while this build is selected. Falls back to the spec's. */
  skills: string[];
}

export interface ShowcaseSpec {
  id: string;
  label: string;
  icon?: string;
  tagline?: string;
  traits: string[];
  /** Set only on classes that have a support spec. */
  role?: SpecRole;
  skills: string[];
  video?: string;
  /** Guide page; undefined until the class and spec are published. */
  href?: string;
  builds: ShowcaseBuild[];
  defaultBuild?: string;
}

export interface ShowcaseClass {
  id: string;
  title: string;
  baseClass: string;
  /** Class page of the guides; undefined until the class is published. */
  href?: string;
  /** Off-site guide that `/<class>/` redirects to while the class is unpublished
   *  (`legacyGuide` in src/data/redirects/classes.json). */
  externalGuide?: { url: string; source: string };
  /** Small class icon, as in the guide lists. */
  icon?: string;
  accent: string;
  particles: string;
  art?: string;
  /** Picker tile and emblem made by `npm run data:showcase`. */
  tile: string;
  /** Tall portrait crop (132×198), also made by `npm run data:showcase`. */
  portrait: string;
  emblem: string;
  focus: { x: number; y: number };
  adjust: { x: number; y: number; scale: number };
  specs: ShowcaseSpec[];
}

export interface ShowcaseGroup {
  id: string;
  label: string;
  /** Crest of the base class, used as a mask. */
  crest: string;
  classes: ShowcaseClass[];
}

/** --purple-bright, for classes without their own accent. */
const DEFAULT_ACCENT = '#a37dd4';

/** Where the clips are served from: `public/media` by default, or a bucket. */
const MEDIA_BASE = (import.meta.env.PUBLIC_MEDIA_BASE ?? '/media').replace(/\/+$/, '');

function mediaUrl(name?: string): string | undefined {
  return name ? `${MEDIA_BASE}/showcase/${name}` : undefined;
}

/** Button text for the hosts of the legacy guides; others show their host name. */
const GUIDE_SOURCES: Record<string, string> = {
  'mokokompendium.pages.dev': 'Mokokompendium',
  'lostark-nexus-archive.pages.dev': 'Nexus Archive',
  'docs.google.com': 'Google Doc',
};

/** The legacy guide of an unpublished class, the same destination as its `/<class>/` redirect. */
function externalGuideOf(id: string): ShowcaseClass['externalGuide'] {
  const url = (classRedirects as Record<string, { legacyGuide?: string }>)[id]?.legacyGuide;
  if (!url) return undefined;
  const host = new URL(url, 'https://example.invalid').host;
  return { url, source: GUIDE_SOURCES[host] ?? host.replace(/^www\./, '') };
}

export async function getShowcaseGroups(): Promise<ShowcaseGroup[]> {
  const [classes, specs, builds] = await Promise.all([
    getCollection('classes'),
    getCollection('specs'),
    getCollection('builds'),
  ]);

  const entries = classes
    .sort((a, b) => a.data.title.localeCompare(b.data.title))
    .map((cls): ShowcaseClass => {
      const look = cls.data.showcase;
      const classSpecs = specs
        .filter((spec) => spec.data.class === cls.id)
        .sort((a, b) => a.data.order - b.data.order);
      const showRoles = classHasRoles(classSpecs);

      return {
        id: cls.id,
        title: cls.data.title,
        baseClass: cls.data.baseClass,
        href: isPublished(cls) ? `/guides/${cls.id}/` : undefined,
        externalGuide: isPublished(cls) ? undefined : externalGuideOf(cls.id),
        icon: cls.data.icon ? img(cls.data.icon) : undefined,
        accent: look?.accent ?? DEFAULT_ACCENT,
        particles: look?.particles ?? 'motes',
        art: cls.data.background ? img(cls.data.background) : undefined,
        tile: `/images/showcase/tiles/${cls.id}.webp`,
        portrait: `/images/showcase/portraits/${cls.id}.webp`,
        emblem: `/images/showcase/emblems/${cls.id}.webp`,
        focus: { x: look?.portrait.x ?? 0.5, y: look?.portrait.y ?? 0.33 },
        adjust: look?.art ?? { x: 0, y: 0, scale: 1 },
        specs: classSpecs.map((spec): ShowcaseSpec => {
          const href =
            isPublished(cls) && isPublished(spec) ? `/guides/${cls.id}/${leafIdOf(spec)}/` : undefined;
          const specVideo = mediaUrl(spec.data.showcase?.video);
          const specBuilds = href
            ? builds
                .filter((build) => build.data.spec === spec.id && isPublished(build))
                .sort((a, b) => a.data.order - b.data.order)
            : [];
          const recommended = recommendedBuild(spec, specBuilds);
          const ownSkills = spec.data.showcase?.signatureSkills ?? [];
          const specSkills = ownSkills.length > 0 ? ownSkills : (look?.signatureSkills ?? []);

          return {
            id: leafIdOf(spec),
            label: plainText(spec.data.label),
            icon: arkPassiveIconSrc(spec.data.arkPassive, cls.data.title),
            tagline: spec.data.tagline,
            traits: spec.data.traits,
            role: showRoles ? roleOf(spec) : undefined,
            skills: specSkills,
            video: specVideo,
            href,
            builds: specBuilds.map((build) => ({
              id: leafIdOf(build),
              label: build.data.label,
              summary: build.data.summary,
              cores: build.data.cores,
              icon: build.data.icon ? skillIcon(build.data.icon) : undefined,
              ratings: build.data.ratings,
              recommended: build === recommended,
              href: buildHref(href ?? '', leafIdOf(build)),
              video: mediaUrl(build.data.showcase?.video) ?? specVideo,
              skills: build.data.showcase?.signatureSkills.length ? build.data.showcase.signatureSkills : specSkills,
            })),
            defaultBuild: recommended ? leafIdOf(recommended) : undefined,
          };
        }),
      };
    });

  return baseClasses
    .map((label) => {
      const id = label.toLowerCase().replace(/\s+/g, '-');
      return {
        id,
        label,
        crest: `/images/showcase/groups/${id}.webp`,
        classes: entries.filter((cls) => cls.baseClass === label),
      };
    })
    .filter((group) => group.classes.length > 0);
}
