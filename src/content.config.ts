import { defineCollection, reference, z } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { baseClasses } from './lib/baseClasses';
import { ARTICLE_PATH_PATTERN } from './lib/articlePaths';
import { creatorLanguages, creatorPlatforms } from './lib/creatorOptions';
import { playstyleSchema } from './lib/playstyle';

/** Base name of a showcase clip under the media root, without extension, e.g. "souleater/full-moon". */
const showcaseVideo = z
  .string()
  .regex(/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/, 'Use a base name without extension, e.g. "souleater/full-moon"')
  .optional();

/** Skill names shown as icons on the showcase, e.g. ["Astaros", "Gluttony"]. */
const signatureSkills = z.array(z.string()).default([]);

/**
 * Class landing pages (`/guides/<class>/`). One YAML file per class in
 * `src/content/classes`, e.g. `souleater.yaml`.
 */
const classes = defineCollection({
  loader: glob({ base: './src/content/classes', pattern: '**/*.{yaml,yml,json}' }),
  schema: z.object({
    /** Text shown as the <h1> of the hero and the page title. */
    title: z.string(),
    subtitle: z.string().optional(),
    description: z.string().optional(),
    /** Base class this class belongs to, used to group the guide lists. */
    baseClass: z.enum(baseClasses),
    heroImage: z.string().optional(),
    /** Class icon shown next to the class name, e.g. "images/ClassIcons/Assassin/Assassin_Souleater.png". */
    icon: z.string().optional(),
    /** Official class artwork shown on tier list cards, e.g. "images/ClassBackgrounds/Mage/BG_Arcanist.png". */
    background: z.string().optional(),
    lastUpdated: z.string().optional(),
    editors: z.string().optional(),
    /** Italic note under the hero. HTML tags are allowed. */
    note: z.string().optional(),
    /** How the class looks in the class showcase on the home page. Regenerate portraits with `npm run data:showcase` after changing `portrait`. */
    showcase: z
      .object({
        /** Class colour: backdrop tint, glow, emblem and particles. */
        accent: z
          .string()
          .regex(/^#[0-9a-f]{6}$/i, 'Use a six-digit hex colour, e.g. "#af37cd"')
          .optional(),
        /** Ambient particle effect. */
        particles: z.enum(['embers', 'petals', 'sparks', 'motes']).default('motes'),
        /** Centre of the face in the `background` artwork, as fractions of its width and height. Places the character on the stage. */
        portrait: z
          .object({
            x: z.number().min(0).max(1),
            y: z.number().min(0).max(1),
            /** Width of the roster crop, as a fraction of the artwork width. */
            size: z.number().min(0.05).max(1).default(0.2),
          })
          .default({ x: 0.5, y: 0.33, size: 0.2 }),
        /** Fine-tuning on the stage: offsets in % of the artwork size, and zoom. */
        art: z
          .object({
            x: z.number().default(0),
            y: z.number().default(0),
            scale: z.number().min(0.5).max(2).default(1),
          })
          .default({ x: 0, y: 0, scale: 1 }),
        /** Used by specs that do not list their own. */
        signatureSkills,
      })
      .optional(),
    /** Hides the class and its pages from the site until set to false. */
    incomplete: z.boolean().default(false),
  }),
});

/**
 * Playstyles / specializations (`/guides/<class>/<spec>/`). One YAML file per
 * spec in `src/content/specs/<class>/`, e.g. `souleater/full-moon.yaml`.
 * The id is `<class>/<spec>`.
 */
const specs = defineCollection({
  loader: glob({ base: './src/content/specs', pattern: '**/*.{yaml,yml,json}' }),
  schema: ({ image }) =>
    z.object({
    /** Class id this spec belongs to, e.g. "souleater". */
    class: z.string(),
    /** Display name, e.g. "Full Moon Harvester". Supports inline `[[…]]` references, like the tagline. */
    label: z.string(),
    /** One-line description shown on the class comparison card. Supports inline `[[skill:…]]`, `[[core:…]]`, `[[engraving:…]]`, `[[passive:…]]` and `[[tripod:…]]` tooltips. */
    tagline: z.string().optional(),
    /** Short bullet points shown as tags on the class comparison card. */
    traits: z.array(z.string()).default([]),
    /** Sort order on the class page (ascending). */
    order: z.number().default(0),
    /** Build file name (without extension) shown when no ?build= is given. */
    defaultBuild: z.string().optional(),
    /** Hero artwork; builds without their own inherit it. Falls back to the class. Relative paths are resolved from the YAML file, e.g. "../../builds/souleater/full-moon/assets/hero.webp". */
    heroImage: z.union([image(), z.string()]).optional(),
    /** Editors; builds without their own inherit it. Falls back to the class. */
    editors: z.string().optional(),
    /** Marks a support build. Omitted or false means DPS. On classes with a support spec, specs are labelled DPS or Support. */
    support: z.boolean().default(false),
    /** Name of the Ark Passive node whose icon is the spec icon, e.g. "Order of the Emperor" for Arcanist. */
    arkPassive: z.string().optional(),
    /** How the spec plays, scored 1-5 for the class selection quiz. */
    playstyle: playstyleSchema.optional(),
    /** Extras for the class showcase on the home page. */
    showcase: z.object({ video: showcaseVideo, signatureSkills }).optional(),
    /** Hides the spec and its pages from the site until set to false. */
    incomplete: z.boolean().default(false),
  }),
});

/**
 * Ark Grid builds. One MDX file per build in `src/content/builds/<class>/<spec>/`,
 * e.g. `souleater/full-moon/333-possession.mdx`. The file name (without
 * extension) is the build id used by `?build=<id>`. The whole body is
 * build-specific: every section can differ between builds.
 */
const builds = defineCollection({
  loader: glob({ base: './src/content/builds', pattern: '**/*.{md,mdx}' }),
  schema: ({ image }) =>
    z.object({
    /** Spec id this build belongs to, e.g. "souleater/full-moon". */
    spec: z.string(),
    /** Name of the build button, e.g. "333 Possession". */
    label: z.string(),
    /** One-line description shown on the class comparison card. Supports inline `[[skill:…]]`, `[[core:…]]`, `[[engraving:…]]`, `[[passive:…]]` and `[[tripod:…]]` tooltips. */
    summary: z.string().optional(),
    /**
     * Ark Grid cores, shown under the summary on the class card and the showcase. One entry
     * per slot, by name as in the game ("Soul Core", or "Soul Core#673012433" for a shared
     * name); a list in place of a name gives alternatives for that slot. Sorted Sun, Moon, Star.
     *
     *   cores: ["Wind Blade", "Swift", ["Gale Slash", "Driving Hit"]]
     */
    cores: z.array(z.union([z.string(), z.array(z.string()).min(2)])).optional(),
    /** Icon on the class comparison card: a skill name or registry id (e.g. "Astaros"), or an image path. */
    icon: z.string().optional(),
    /** Ratings 0–10 (decimals allowed) shown as bars on the class comparison card. Each one is optional. */
    ratings: z
      .object({
        difficulty: z.number().min(0).max(10).optional(),
        ceiling: z.number().min(0).max(10).optional(),
        popularity: z.number().min(0).max(10).optional(),
      })
      .optional(),
    /** Sort order within the spec (ascending). */
    order: z.number().default(0),
    /** Hero <h1> of the build. */
    title: z.string(),
    /** Small uppercase kicker above the title, e.g. "333 망소빙". */
    subtitle: z.string().optional(),
    /** Description used for <meta name="description">. */
    description: z.string().optional(),
    /** Hero artwork. Falls back to the spec, then the class. Relative paths are resolved from the file, e.g. "./assets/hero.webp". */
    heroImage: z.union([image(), z.string()]).optional(),
    lastUpdated: z.string().optional(),
    /** Editors. Falls back to the spec, then the class. */
    editors: z.string().optional(),
    /** Italic note under the hero. HTML tags are allowed. */
    note: z.string().optional(),
    /**
     * Class showcase (`/classes/`): the clip, and the skills shown as icons while this
     * build is selected. Both fall back to the spec's. Fill the skills from the DPS
     * Distribution with `npm run data:signature-skills`.
     */
    showcase: z.object({ video: showcaseVideo, signatureSkills }).optional(),
    /** Hides the build from the site until set to false. */
    incomplete: z.boolean().default(false),
  }),
});

/**
 * Shared blocks of a spec, shown above the build picker of every build. One MDX
 * file per block, next to the spec's YAML in `src/content/specs/<class>/`, named
 * `<spec>.shared.mdx`, e.g. `souleater/full-moon.shared.mdx`. Collapsed by default.
 */
const specBlocks = defineCollection({
  loader: glob({
    base: './src/content/specs',
    pattern: '**/*.shared.{md,mdx}',
    generateId: ({ entry }) => entry.replace(/\.shared\.(md|mdx)$/, '/shared'),
  }),
  schema: z.object({
    /** Spec id this block belongs to, e.g. "souleater/full-moon". */
    spec: z.string(),
    /** Dropdown title, e.g. "Shared Notes". */
    label: z.string(),
    /** Sort order among the blocks of one spec (ascending). */
    order: z.number().default(0),
  }),
});

/**
 * Standalone articles, served from the site root at their `path`. One MDX file
 * per article in `src/content/articles/`. Files starting with `_` (such as
 * `_template.mdx`) are not published.
 */
const articles = defineCollection({
  loader: glob({ base: './src/content/articles', pattern: '**/[^_]*.{md,mdx}' }),
  schema: ({ image }) =>
    z.object({
    /** Page title, shown as the <h1> of the hero and in cards and search. */
    title: z.string(),
    /** URL of the article from the site root, e.g. "ark-grid" or "ark-grid/tier-list". */
    path: z.string().regex(ARTICLE_PATH_PATTERN, 'Use lowercase letters, numbers and hyphens, separated by "/"'),
    subtitle: z.string().optional(),
    /** One-line summary shown on cards, search results and hover previews. Supports inline `[[…]]` references. */
    summary: z.string().optional(),
    /** Description used for <meta name="description">. Falls back to the summary. */
    description: z.string().optional(),
    /** Publish date. Articles are listed newest first. */
    date: z.coerce.date(),
    lastUpdated: z.string().optional(),
    /** Hero artwork, also used as the thumbnail in cards, search and hover previews. Relative paths are resolved from the article file, e.g. "./assets/01.jpg". Recommended ratio 32:17. */
    heroImage: z.union([image(), z.string()]).optional(),
    /** Icon shown next to the title in search results. */
    icon: z.string().optional(),
    editors: z.string().optional(),
    /** Italic note under the hero. HTML tags are allowed. */
    note: z.string().optional(),
    /** Used to filter the article list on the home page. */
    tags: z.array(z.string()).default([]),
    /** Shows the article in the Guides dropdown, under a subsection with this name, e.g. "Ark Grid". */
    navGroup: z.string().trim().min(1).optional(),
    /** Hides the article from routes, the home page, search and links until set to false. */
    incomplete: z.boolean().default(false),
    /** Keeps the article out of the home page, search and the Guides dropdown. It is still built at its path and can be linked to. */
    hidden: z.boolean().default(false),
  }),
});

/**
 * Chaos build of a class, shown on its class page under Specializations. One
 * MDX file per class in `src/content/chaos/`, named after the class id, e.g.
 * `bard.mdx`. The body is plain MDX: paste `<SkillCard>` blocks from a build
 * page. Files starting with `_` (such as `_template.mdx`) are not published.
 */
const chaosBuilds = defineCollection({
  loader: glob({ base: './src/content/chaos', pattern: '[^_]*.{md,mdx}' }),
  schema: z.object({
    /** Section heading on the class page. */
    label: z.string().default('Chaos Build'),
    /** Short intro shown above the skills. Supports inline `[[skill:…]]` references. */
    summary: z.string().optional(),
    /** The in-game skill code for this build. Whitespace is stripped; the copy button only appears when set. */
    code: z
      .string()
      .regex(/^[0-9A-F\s]+$/i, 'Skill code must be hexadecimal')
      .transform((value) => value.replace(/\s+/g, ''))
      .optional(),
    /** Text of the copy button. */
    codeLabel: z.string().default('Copy skill code'),
    /** Hides the chaos build from the class page until set to false. */
    incomplete: z.boolean().default(false),
  }),
});

/**
 * Class-level identity section, shown on the class page above Specializations.
 * One MDX file per class in `src/content/identity/`, named after the class id,
 * e.g. `arcanist.mdx`. The body is plain MDX, so it can use `<ArcanaGrid>` and
 * other guide components. Files starting with `_` are not published.
 */
const identity = defineCollection({
  loader: glob({ base: './src/content/identity', pattern: '[^_]*.{md,mdx}' }),
  schema: z.object({
    /** Section heading on the class page. */
    label: z.string().default('Identity'),
    /** Short intro above the body. Supports inline `[[arcana:…]]` references. */
    summary: z.string().optional(),
    /** Keeps the file but leaves the section off the class page. */
    hidden: z.boolean().default(false),
  }),
});

/**
 * Content creators on `/creators/`: one JSON list in `src/content/creators.json`.
 * Each object needs a unique `id` (lowercase, hyphens, e.g. "memorizer92") and the
 * fields below; the page orders them itself (recommended, then informational, then by name).
 */
const creators = defineCollection({
  loader: file('./src/content/creators.json'),
  schema: z.object({
    /** Name shown on the card. */
    name: z.string(),
    /** Platform of the main link: sets the button ("Watch on YouTube") and the badge on the picture. */
    platform: z.enum(creatorPlatforms),
    /** Main link, e.g. "https://www.youtube.com/@memorizer92". */
    href: z.string().url(),
    /** Language of their content. The page shows English creators until the visitor picks another language. */
    language: z.enum(creatorLanguages).default('en'),
    /** Class they're known for: its art is the card background and its tag is gold. */
    main: reference('classes').optional(),
    /**
     * Other classes they play. Creators with no classes at all count as informational
     * and only show while no class filter is on.
     */
    classes: z.array(reference('classes')).default([]),
    /** Makes guides or general content too: adds an "Informational" tag and lists them before class players. */
    informational: z.boolean().default(false),
    /** One or two sentences about their content. */
    description: z.string(),
    /**
     * Profile picture URL, copied from their YouTube or Twitch channel (not Instagram: its links expire).
     * Without one, or if the link stops working, the card shows their initials.
     */
    avatar: z.string().url().optional(),
    /** Other links, shown as icons after the main button. */
    socials: z.array(z.object({ platform: z.enum(creatorPlatforms), href: z.string().url() })).default([]),
    /** Gold border, and first in the list. */
    recommended: z.boolean().default(false),
  }),
});

export const collections = { classes, specs, builds, specBlocks, articles, chaosBuilds, identity, creators };
