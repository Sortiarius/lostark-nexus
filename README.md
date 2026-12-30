# Lost Ark Guide Template

An [Astro](https://astro.build) template for building Lost Ark class/build guides.
Every guide is a single **MDX file**: the frontmatter describes the page shell
(hero, top nav, side nav) and the body describes each section with content
components. Styling, assets and behaviour are copied from the original
[333 Souleater guide](https://soukaiwot.github.io/333-souleater/souleater).

## 🧞 Commands

| Command                   | Action                                           |
| :------------------------ | :----------------------------------------------- |
| `npm install`             | Installs dependencies                            |
| `npm run dev`             | Starts local dev server at `localhost:4321`      |
| `npm run build`           | Build your production site to `./dist/`          |
| `npm run preview`         | Preview your build locally, before deploying     |
| `npm run data:arkgrid`    | Regenerate `src/data/arkgrid-cores.json` from `gamedata/` |
| `npm run data:arkpassive` | Regenerate `src/data/arkpassive-nodes.json` + fetch any missing icons |
| `npm run data:engravings` | Regenerate `src/data/engravings.json` + fetch any missing icons |
| `npm run data:map-icons` | Regenerate `src/data/map-icons.json` (add `--check-cdn` to verify every icon URL) |
| `npm run data:skills` | Regenerate `src/data/skills.json` (add `--check-cdn` to verify every icon URL) |
| `npm run data:tripods` | Regenerate `src/data/tripods.json` + fetch any missing icons |
| `npm run data:showcase` | Convert class artwork to WebP and regenerate the portraits and emblems of the class showcase |
| `npm run data:signature-skills` | Fill each build's showcase skills from its DPS Distribution (add `--dry` to only list them) |
| `npm run encode:showcase` | Encode a gameplay capture for the class showcase (needs `ffmpeg`) |
| `npm run astro -- --help` | Get help using the Astro CLI                     |

## 📁 Project structure

```text
/
├── public/
│   ├── css/style.css        # design system copied from the original site
│   └── images/              # all guide artwork (skills, runes, cores, …)
├── scripts/
│   ├── lib/                 # shared game-text renderer + class-name lookup
│   ├── build-arkgrid.mjs    # regenerates the Ark Grid core database (read-only on gamedata/)
│   ├── build-arkpassive.mjs # regenerates the Ark Passive node database + icons
│   ├── build-engravings.mjs # regenerates the engraving database + icons
│   ├── build-map-icons.mjs  # regenerates the minimap icon list (icons stay on the CDN)
│   ├── build-skills.mjs     # regenerates the skill database (icons stay on the CDN)
│   └── build-tripods.mjs    # regenerates the skill tripod database + icons
└── src/
    ├── components/guide/    # content components used inside MDX
    ├── content/
    │   ├── classes/         # ← one .yaml per class (landing page)
    │   ├── specs/<class>/   # ← one .yaml per specialization
    │   └── builds/<class>/<spec>/  # ← one .mdx per Ark Grid build
    ├── data/arkgrid-cores.json     # generated Ark Grid core names + 10–20p effects
    ├── data/arkpassive-nodes.json  # generated Ark Passive nodes, icons + per-level effects
    ├── data/engravings.json        # generated engravings, icons + max-level effects
    ├── data/map-icons.json         # generated minimap icon ids + names
    ├── data/skills.json            # generated skills, CDN icons + per-level effects
    ├── data/tripods.json           # generated skill tripods, icons + effects per tier
    ├── layouts/GuideLayout.astro
    ├── lib/arkTooltip.ts    # shared hover card (cores + passives + engravings + skills + tripods)
    ├── lib/arkpassive.ts    # label → ark passive node resolution
    ├── lib/build-ids-plugin.mjs # Satteri plugin: prefixes <Section> and <Sub> ids per build
    ├── lib/builds.ts        # build ids, scoped anchors, ?build= links
    ├── lib/engravings.ts    # label → engraving resolution
    ├── lib/skills.ts        # skill id → name/icon registry + skill database lookup
    ├── lib/tripods.ts       # skill → per-tier tripod lookup + selection parsing
    └── pages/
        ├── index.astro      # class list
        └── guides/
            ├── [class]/index.astro          # class comparison page
            └── [class]/[spec]/index.astro   # spec page with its builds
```

Routes:

| URL | Source |
| :-- | :----- |
| `/` | home page: class showcase, new-player track, quick links and searchable articles; `?class=<id>&spec=<id>&build=<id>` opens a showcase selection |
| `/guides/<class>/` | class comparison page: one card per spec |
| `/guides/<class>/<spec>/` | spec page; `?build=<id>` opens a specific build |

## 🎬 Class showcase

The class showcase at the top of the home page shows every class, including `incomplete` ones; those say "Guide coming
soon" instead of linking to a guide. Its look is set in the class and spec files, and
every field is optional:

```yaml
# src/content/classes/souleater.yaml
showcase:
  accent: "#b04be0"           # tint, glow, emblem and particles
  particles: embers           # embers, petals, sparks or motes
  portrait: { x: 0.7, y: 0.28, size: 0.2 }  # centre of the face and crop width, 0–1
  art: { x: 0, y: 0, scale: 1 }             # fine-tuning on the stage
  signatureSkills: ["Astaros", "Gluttony"]

# src/content/specs/souleater/full-moon.yaml
showcase:
  video: souleater/full-moon  # clip name, without extension
  signatureSkills: ["Astaros"] # replaces the class list

# src/content/builds/souleater/full-moon/333-possession.mdx (frontmatter)
showcase:
  signatureSkills: ["Astaros", "Gluttony", "Vestige", "Guillotine Swing"] # replaces the spec list
```

The skill icons change with the selected build. `npm run data:signature-skills` fills
them in for builds with a `<DpsDistribution>`: the four skills with the largest share,
leaving out entries that are not skills, such as "Other" or bleeds. Builds that already
list skills are never changed, so edit the generated lists freely.

Run `npm run data:showcase` after adding a class or changing its `background`, `icon`
or `portrait`. It also makes the tiles of the class picker, and downloads the base
class crests from the AGS CDN (`class_symbol_<number>`). The picker groups classes by
`baseClass`; a new base class also needs an entry in `CRESTS` in
`scripts/build-showcase-art.mjs`.

**Gameplay clips.** A clip replaces the character artwork and the large emblem; those
only show for specs without one. Pick 7–20 seconds with the fight a little right of the centre, because text covers
the left side. Then encode it, giving the start and length in seconds. The optional crop
(`width:height:x:y` in pixels of the capture, close to 16:9) cuts off the interface:

```sh
npm run encode:showcase -- capture.mp4 souleater/full-moon 12 15
npm run encode:showcase -- capture.mp4 scrapper/ultimate-skill-taijutsu 27 7 1306:734:650:170
```

The last half second blends into the start, so the clip loops without a jump.

This writes `.webm`, `.mp4`, `-sm.mp4` (phones) and `.webp` (poster) to
`public/media/showcase/`. The files are committed and deployed with the site. That is
fine for a limited number of clips: each adds about 6 MB, and git keeps every version.
To move them to a bucket (e.g. Cloudflare R2), upload that folder, allow the site's
domain in the bucket's CORS settings, and set `PUBLIC_MEDIA_BASE` to its address when
building, so that `$PUBLIC_MEDIA_BASE/showcase/souleater/full-moon.webm` works.
A build can set its own
`showcase.video` in its frontmatter. Specs without a clip show tinted artwork.

## ✍️ Adding a class, spec or build

Every class, specialization and Ark Grid build is its own file, so nothing in
the code needs to change to add one.

**Class** — `src/content/classes/<class>.yaml`:

```yaml
title: Souleater
subtitle: Lost Ark Class Guide
logo: Souleater Guide
heroImage: images/background/souleater.png
editors: me :3
note: Pick a specialization below.   # optional, HTML allowed
```

**Specialization** — `src/content/specs/<class>/<spec>.yaml`. The file name is the
spec slug, so `full-moon.yaml` gives `/guides/souleater/full-moon/`:

```yaml
class: souleater
label: Full Moon Harvester
tagline: Stygian burst built around Deathlord Mode and Destiny.
traits: [Burst, Deathlord Mode]
order: 1                       # sort order on the class page
defaultBuild: 333-possession   # build shown without ?build=
```

**Build** — `src/content/builds/<class>/<spec>/<build>.mdx`. The file name is the
build id used in `?build=`. Everything in the body can differ from other builds
of the same spec: cores, passives, engravings, skills, gems, rotation, FAQ and text.

```yaml
---
spec: souleater/full-moon      # <class>/<spec>, must match a spec file
label: 333 Possession          # build button text
summary: Relic-free Order cores with Possession.   # card tooltip
order: 1
title: Souleater Guide         # hero title
subtitle: 333 망소빙
logo: 333 Full Moon Guide
lastUpdated: May 20, 2026
---
```

Then compose the body with components and markdown. Every `<Section id="…">` is
namespaced automatically, so the same section ids can be reused in other builds:

```mdx
<Section id="skills" title="Skills">
  <div class="skill-grid">
    <SkillCard
      name="Astaros: 3-2-1"           <!-- "Astaros" = name, "3-2-1" = tripod chips -->
      level="Lvl 14"
      runes={[{ icon: 'runes/wealth_epic.webp', label: 'Wealth' }]}
      tags={[{ label: 'Damage', type: 'damage' }]}
      tripods={['Mind Enhancement — MP Cost Decrease']}
    />
  </div>
</Section>
```

Hero artwork (`heroImage`) and `editors` are inherited: a build uses its own value,
otherwise its spec's, otherwise its class's. Set them on the spec or build only to override.

Components are available without imports in build files.

Builds are switched in place with the badges under the hero. The chosen build is
written to `?build=<id>`, so any build can be linked directly, and the class
comparison cards link to each build. When a spec has several builds, the sidebar also
shows a card for each one. Those keep the reader at the same section: the `<Section>` or
`<Sub>` with the same `id` in the new build, else its parent section, else the top of the
build. Use the same ids across a spec's builds so this works.

The table of contents is generated from the `<Section>` and `<Sub>` tags of every build: the
sidebar lists the active build's sections. It is
hidden on screens narrower than 1300px. Give every `<Section>` and `<Sub>` a `title` and
an `id` that is unique within its file.

Nest `<Sub>` inside a `<Section>` to add a subheading, and nest another `<Sub>` inside it for
a deeper one. The heading level follows the nesting: 3 directly under a `<Section>`, then 4, 5
and 6. Nesting deeper than h6, or a `<Sub>` outside any `<Section>`, fails the build.

```mdx
<Section id="cores" title="Cores">
  <Sub id="soul-cores" title="Soul Cores">
    <Sub id="soul-core-stats" title="Stats">…</Sub>
  </Sub>
</Section>
```

Wrap skill cards in `<div class="skill-grid">` to get the Mokokompendium-style
responsive card grid. Each card shows the icon, level, name and rune pills
inline; the part of `name` after `:` becomes the small tripod chips on the
right. Every card has a chevron accordion: `tags` (types `damage`, `synergy`, `meter`,
`counter`, `weakpoint`, `stagger` and `utility`) render first inside it,
followed by `tripods` and any child content.

Markdown works everywhere (including inside component bodies), so headings,
lists, links, `**bold**` and `<s>strike</s>` can be used in prose sections.

### Available components

| Component | Purpose |
| :-------- | :------ |
| `Section` | `<Section id="…" title="…">` — one anchored section with an `<h2>` |
| `Sub` | `<Sub id="…" title="…">` — anchored subheading inside a `Section` or another `Sub`, `<h3>` to `<h6>` by depth |
| `NoteBox` | Gold-bordered callout |
| `Footnote` | Small italic note under a block |
| `SynergyBox` | Party synergy header + description + skill list |
| `ArkCores` | Ark Grid core grid with `tabs` (`Sun/Moon/Star`) and `cores`; hovering a core name opens its point-by-point tooltip |
| `ArkGrid` / `ArkColumn` / `ArkRow` | Ark passive tree columns and rows |
| `ArkItem` | One passive node — the icon is resolved from `label` (`value` shows the rank); hovering opens its level tooltip |
| `Tabs` + `Panel` | Switchable panels (`variant="tabs"` or `"pills"`) |
| `Engravings` | Engraving pills (`core` gives the gold border); the icon resolves from the label and hovering opens its tooltip |
| `SkillCard` | Compact skill card in a `.skill-grid` (icon resolved from `name`, level, rune pills, `tripods="1-(2|3)-X"` selection rendered as tier-coloured icons with numbered badges, accordion holding tags + child content); hovering the icon or name opens the skill tooltip at the card's level, hovering a tripod opens its tooltip |
| `Tripod` | Inline tripod mention in prose — `<Tripod skill="Death Yard" name="Cry of the Dead" />` (or `tier={2} option={2}`):16px icon bubble + name + tooltip |
| `Skill` | Inline skill mention — `<Skill name="Astaros" level="Lvl 14" />` (`level` optional, max level otherwise) |
| `Engraving` | Inline engraving mention — `<Engraving name="Grudge" />` |
| `Core` | Inline ark grid core mention — `<Core name="Soul Core" />` |
| `ArkPassive` | Inline ark passive mention — `<ArkPassive name="Soul Guide" value="2/5" />` (`value` optional, max level otherwise) |
| `Icon` | Inline minimap icon with its name — `<Icon name="Legion Raid" />` (see [Minimap icons](#minimap-icons)) |
| `GemRow` | Gem priority card (`type="dmg" \| "cdr"`, `steps=[…]` — skill icons resolved from the refs, each with a tooltip) |
| `DpsDistribution` | Bar + donut Chart.js charts (`data=[{label,value,color,icon}]`; `icon` resolved from `label` when omitted) |
| `Rotation` + `RotationCard` | Rotation cards (`steps`, `highlight`, note slot — icons resolved from the refs, each with a tooltip). Steps can be battle items too: `{ item: 'Atropine Potion' }` (`id` / `grade` optional), or just the item's name when no skill shares it |
| `Faq` + `FaqItem` | Accordion (`<FaqItem q="Question">answer</FaqItem>`) |
| `Resources` + `Resource` | Resource link list with `notes` |

Spec taglines and build summaries (frontmatter) can reference game data inline.
`RichText` renders each reference as the same chip, with the same tooltip, as
the matching component:

| Reference | Component | Example |
| :-------- | :-------- | :------ |
| `[[skill:Name@level#id]]` | `Skill` | `[[skill:Astaros@14]]` (`@level` optional, `#id` for shared names) |
| `[[core:Name#id]]` | `Core` | `[[core:Soul Core]]` (`#id` for ambiguous names) |
| `[[engraving:Name#id]]` | `Engraving` | `[[engraving:Grudge]]` |
| `[[passive:Name@rank#id]]` | `ArkPassive` | `[[passive:Soul Guide@2/5]]` |
| `[[tripod:Skill/Tripod]]` | `Tripod` | `[[tripod:Death Yard/Cry of the Dead]]` or `[[tripod:Death Yard/2.2]]` (tier.option) |
| `[[icon:id\|label]]` | `Icon` | `[[icon:legion-raid]]`, `[[icon:legion-raid\|Raids]]` or `[[icon:legion-raid\|nolabel]]` |

The chips don't navigate when they sit inside a card link. The same references
work in a spec's `label`, which is shown on its class card and hero title, and in
a `TableRow` `label`.

Skill references accept a short id (`'astaros'`), a path
(`'skills/astaros.webp'`) or an object `{ icon, label }`. Short ids live in
`src/lib/skills.ts` — add new skills there.

Image paths are resolved relative to `public/images/`, so both
`'skills/astaros.webp'` and `'images/skills/astaros.webp'` work.

### Ark Grid core tooltips

`ArkCores` renders a Mokokompendium-style hover card for every core in its
`cores` list: header (icon, name, category · grade) plus one row per point
threshold (10p, 14p, 17p, 18p, 19p, 20p) with the game's colored effect text.

The data comes from `src/data/arkgrid-cores.json`, generated from the game
database dumps in `gamedata/` (opened read-only):

```sh
npm run data:arkgrid
```

It also writes `src/data/arkgrid-sets.json`, which `ArkSpecCores` uses: the three
Sun/Moon/Star core sets of every spec. The game data does not say which spec a
core belongs to, so each spec is anchored to one of its Sun cores in
`scripts/data/arkgrid-spec-anchors.json` (from the Maxroll Ark Grid overview).
Add an anchor when a class is added; the script fails if an anchor is missing or
both specs of a class land in the same half of the six sets.

The script (`scripts/build-arkgrid.mjs`) resolves every one of the 558 cores —
30 classes × 18 Order cores plus the 18 class-agnostic Chaos cores — in two grades:
`cores` from the Ancient (highest) grade row and `relicCores` from the Relic row.
Both share the same core ids, so `arkgrid-sets.json` covers both. It localizes names and descriptions, evaluates the
game's `<$CALC …/>` / `<$TABLE_…/>` macros against `CombatEffect`, `SkillBuff`,
etc., and prints a validation report (entry counts, unresolved keys, the few
effects that depend on your character's stats and are kept as `[…]`). Re-run it
whenever `gamedata/` is updated.

Core entries are matched by `label` (must be unique across the game) or can be
pinned explicitly:

```mdx
<ArkCores
  tabs={['Sun', 'Moon', 'Star']}
  cores={[
    { icon: 'cores/LOA_Core_Order_Moon.webp', label: 'Soul Core', id: '673012433' },
  ]}
/>
```

Cores default to Ancient. Pass `grade="relic"` to `ArkCores` or `Core` to show
the Relic version instead (`<Core name="Attack" grade="relic" />`).

Only the cores a page actually uses are serialized into a
`<script type="application/json" data-arktip="core">` block at build time
(≈1 KB per core) — nothing is fetched at runtime, so the built site stays fully
static and unused entries never ship. Tooltip keys are grade-qualified
(`ancient:<id>`, `relic:<id>`), so both grades can share one page.

`ArkSpecCores` (the class/spec picker) renders both grades and shows Relic by
default. A Relic/Ancient toggle beside the picker switches between them and
saves the choice in `localStorage` (`ark-core-grade`).

### Ark Passive tooltips

`ArkItem` resolves its own image from the `label`, so the MDX only carries
names and ranks:

```mdx
<ArkItem label="Soul Guide" value="2/5" />
```

Resolution lives in `src/lib/arkpassive.ts` and reads
`src/data/arkpassive-nodes.json` (694 nodes — every class's Enlightenment and
Leap trees plus the class-agnostic Evolution nodes), regenerated with:

```sh
npm run data:arkpassive
```

The generator (`scripts/build-arkpassive.mjs`) localizes names, evaluates the
game's macros (shared with the Ark Grid generator via
`scripts/lib/render-game-text.mjs`), stores the effect at **each level**, and
makes sure every node has a local icon in `public/images/passive/` — missing
ones are downloaded from the AGS CDN (`https://cdn.ags.lol/icon/<slug>.png`),
which is also recorded per node as `cdn`.

Hovering a node opens the same Mokokompendium-style card as the cores, tinted
by tree (amber = Evolution, purple = Enlightenment, cyan = Leap), showing the
effect at the **current level** (from `value`) — or at max level when the node
is fully leveled / carries no rank — with that row highlighted.

Some names exist several times — either class-agnostic vs. class-specific
(`Limit Break`) or with different effects per class (`Instant Spell`). The
resolver prefers the class-agnostic node and warns during the build when it
cannot decide; pin those with `class` or `id`:

```mdx
<ArkItem label="Instant Spell" class="Souleater" />   <!-- or class={405} -->
<ArkItem label="Soul Guide" id="2460400" />
```

`icon="…"` is still accepted as an explicit override when a label cannot be
resolved to a node.

Only the nodes a page uses are serialized, in
`<script type="application/json" data-arktip="passive">` blocks — same
build-time-only, fully static approach as the core tooltips.

### Engraving tooltips

`Engravings` resolves its icons from the labels, so the MDX is just a list of
names (an object with `icon`/`id` is still accepted as an override):

```mdx
<Engravings core engravings={['Grudge', 'Cursed Doll', 'Keen Blunt Weapon']} />
```

The data comes from `src/data/engravings.json` — all **95 engravings** in the
game (43 combat + 52 class), regenerated with:

```sh
npm run data:engravings
```

The generator (`scripts/build-engravings.mjs`) takes the registry from
`EFTable_AbilityEngrave` (the `Ability` table carries 68 more unused
"engraving" rows such as immunities and negatives), reads each engraving's
name and description at its max level (3 levels × 5 points) through the shared
game-text renderer, and downloads every icon from the AGS CDN
(`https://cdn.ags.lol/icon/<slug>.png`) into `public/images/engravings/`.

Hovering a pill opens the Mokokompendium-style card: 44px icon, name and the
max-level effect with the game's colors. Only the engravings a page uses are
serialized into `<script type="application/json" data-arktip="engraving">`
blocks.

### Skill tooltips

Skill icons are **not** stored locally — there are far too many of them.
`src/lib/skills.ts` resolves a skill reference (registry id `"astaros"`,
display name `"Death Yard"` or an icon path) to its entry in
`src/data/skills.json` and hot-links the icon from the AGS CDN
(`https://cdn.ags.lol/icon/<slug>.png`). Every section goes through that one
resolver, so the Skills cards, Gem Priority, Rotation, Party Synergies and the
DPS chart all auto-fill from the skill name — and every one of those icons
opens the same tooltip when hovered (the chart's icons are layered over the
canvas as real `<img>` elements so they can act as triggers):

```mdx
<SkillCard name="Death Yard: 1-(2|3)-X" level="Lvl 7" />
<GemRow type="dmg" title="DMG" steps={['astaros', 'gluttony', 'vestige']} />
```

`icon` is still accepted as an explicit override, and the short ids live in
`src/lib/skills.ts`.

Regenerate the database with:

```sh
npm run data:skills          # add --check-cdn to HEAD every icon URL
```

The generator (`scripts/build-skills.mjs`) writes **2,432 skills** — every
skill with a localized name and an icon — with `name`, `class`, `cdn`,
`maxLevel`, `cooldown` and the effect at **each level**. Effects are evaluated
per level (`<$TABLE_SKILLEFFECT …/>` reads that level's row) and damage macros
are expanded with Mokokompendium's compendium convention — a fixed 140,000
attack power — so the numbers match their published tooltips exactly (Death
Yard L20 = 733,422).

Hovering a skill icon or name opens the Mokokompendium-style card: 64px icon,
name, `Cooldown 16s` line and the description at the card's level (the
`level` prop, e.g. `Lvl 7` → level 7 numbers; max level otherwise). Payloads
are keyed `<id>@<level>` so the same skill can appear at different levels on
one page, and only referenced skills are serialized into
`<script type="application/json" data-arktip="skill">` blocks.

### Skill tripod tooltips

Tripods are kept apart from the skill name: `name="Death Yard"` is the skill
and the selection lives in its own prop, one part per tier (`|` = alternatives,
`X`/empty = no tripod):

```mdx
<SkillCard name="Death Yard" tripods="1-(2|3)-X" level="Lvl 7">

- Cry of the dead - Changes to normal skill

</SkillCard>
```

Each selection resolves to the game's tripod: a **40px icon with a tier-coloured
border** (1 blue, 2 green, 3 yellow) and a **numbered badge** for the option
inside that tier, and hovering it opens the matching tier-tinted tooltip.
The free-text accordion content moved from `tripods` to the default slot
(children), like `FaqItem`.

Regenerate the database with:

```sh
npm run data:tripods
```

The generator (`scripts/build-tripods.mjs`) writes **4,966 tripods across 636
skills** into `src/data/tripods.json`, grouped per skill and per tier (`tiers`
arrays are in slot order, so index + 1 is the option number). Each entry has
`slot`, `name`, `cdn`, `image` and `effect` rendered at the skill's max level —
validated against Mokokompendium's published descriptions (Death Yard /
Damage Amplification = `+6.0% for12s`, Nimble Movement = `+18.0%`, Weak Point
Detection = `+120.0%`). Tier comes from the icon sheet rather than the slot
number, because one skill in the whole database disagrees with the slot rule.
All394 icons are downloaded into `public/images/tripods/` on the first run.

Runes are written as `name@rarity`. The icon, rarity colour and tooltip come from
the item database, so no local image is needed (`{ icon, label }` still works for
custom images):

```mdx
<SkillCard name="Tornado" tripods="3-3-1" level="Lvl 10" runes={['Conviction@Legendary']} />
```

For inline mentions in prose there are the chip components — a 16px icon bubble
plus the name, with the same tooltip. They all share `InlineChip.astro`:

```mdx
…while using the <Tripod skill="Gluttony" name="Possession" /> tripod.
<Tripod skill="Death Yard" tier={2} option={2} />
<Skill name="Astaros" level="Lvl 14" />
<Engraving name="Grudge" />
<Core name="Soul Core" />
<ArkPassive name="Soul Guide" value="2/5" />
```

- Skill names shared by several classes take a `class`: `<Skill name="Last Request" class="Gunslinger" />`. It works on `Skill`, `SkillCard` and `Tripod`, and on `SynergyBox`, `GemRow`, `RotationCard` and `DpsDistribution` for all their skills. An id after the name works wherever a skill is referenced: `Last Request#38230`. Find it in `src/data/skills.json`.
- `Skill` shows max level unless `level` is given (`"Lvl 7"`). `label` overrides the chip text.
- `ArkPassive` shows max level unless `value` is given (`"2/5"` → level 2). Pass `class` or `id` for shared names.
- `Core` and `Engraving` only show their max-level tooltip. Pass `id` when a name is ambiguous.

### Item tooltips

Every item in the game that has a name and an icon can be referenced — gear,
consumables, materials, quest and event items alike. Icons are hot-linked from
the AGS CDN (`https://cdn.ags.lol/icon/<slug>.png`); nothing is copied into
`public/`.

```mdx
<Item name="Ark Grid Stone" />
<Item name="Ark Grid Stone" label="stone" id="1234" />
<GameIcon name="Ark Grid Stone" kind="item" />
```

Some items exist at several ranks under one name, such as astrogems. Set the
rank with `grade` (the rank label, e.g. `Epic`); without it the highest rank is
used:

```mdx
<Item name="Order Astrogem: Stability" grade="Epic" />
```

Inline in frontmatter or prose, use the reference syntax:
`[[item:Ark Grid Stone]]`, `[[item:Ark Grid Stone#1234]]` to pin one of several
items that share a name, or `[[item:Order Astrogem: Stability@Epic]]` to pick a
rank.

Hovering opens a card with the icon, the name in its grade colour, the grade
label, the description and, for astrogems, the processing attempts at that rank
(Uncommon 5, Rare 7, Epic 9 for Stability) and the required willpower. Gear stat
rolls are not included yet.

Items are never added to the header search — they are only reachable through
references on a page.

Regenerate the database with:

```sh
npm run data:items           # add --check-cdn to HEAD every icon URL (slow)
```

The generator (`scripts/build-items.mjs`) reads `gamedata/EFTable_Item.db` and
writes two files: `src/data/items-index.json` (display name → ids) and one
shard per first letter in `src/data/items/` (id → name, grade, icon, description).
Only the shards a page needs are read at build time, so nothing item-related
ships to the browser unless a page references it.

Grade labels and colours (`src/lib/items.ts`, `ITEM_GRADES`) follow the standard
rarity order and are **not** read from the game dumps; check them in-game.

### Minimap icons

`Icon` shows a minimap icon (raid entrances, vendors, quest markers, …) followed
by its name. Icons are hot-linked from the AGS CDN.

```mdx
<Icon name="Legion Raid" />
<Icon name="Legion Raid" label="Legion Raids" />
<Icon id="1_370" label={false} size={32} />
```

`name` works in any spelling (`Legion Raid`, `legion-raid`). `id` also takes the
number of the icon on the CDN: `1_370` is `https://cdn.ags.lol/icon/minimap_symbol_1_370.png`.
Use the number for icons without a name, for greyed-out variants (`1_gray_370`)
and when a name matches several icons. Unknown and ambiguous names are logged
during the build. `size` is in px; the source images are 64px.

In frontmatter and table labels, use `[[icon:legion-raid]]`,
`[[icon:legion-raid|Legion Raids]]` or `[[icon:legion-raid|nolabel]]`.

All ids and names are listed in `src/data/map-icons.json`. Regenerate it with:

```sh
npm run data:map-icons       # add --check-cdn to HEAD every icon URL
```

Names come from the game data. Add names it lacks, such as "Chaos Rift", to
`EXTRA_NAMES` in `scripts/build-map-icons.mjs`.

## 📝 Guide editor

`/editor/` is a rich text editor with a live preview, for people who don't want to write MDX. It writes articles and class guides. Several documents can be open at once, each in its own tab. They stay in the visitor's browser with their images (IndexedDB, `src/scripts/editor/draft.ts`).

- **Import** opens a `.zip` from the editor, an `.mdx` file with its images, or anything on the site. Files of the site come from the `master` branch on GitHub.
- **Export** downloads a `.zip` with the `.mdx` and its images, in the folders where they belong. To add it to the site, unzip it in the root of the repo and check the diff. Only the parts that were edited change; everything else is kept as it was written.

| Path | What it does |
| :-- | :-- |
| `src/pages/editor/index.astro` | The editor page; styles for both themes are in `src/styles/editor.css` |
| `src/pages/editor/preview.astro` | The preview, in an iframe. It draws the MDX with the real guide components |
| `src/pages/editor/*.json.ts` | Names for the search and hover cards, generated from `src/data/` |
| `src/scripts/editor/mdx/` | Reads and writes MDX and frontmatter, and draws MDX in the browser |
| `src/scripts/editor/guideBlocks.ts` | The guide components in the editor: their names, settings and starting content. **Update it when you add a component or change its props** |
| `src/scripts/editor/details.ts` | The settings under "Details". **Update it when you change the schemas in `src/content.config.ts`** |
| `src/scripts/editor/files.ts` | Import, export and the files on GitHub |
| `src/lib/guide-components-plugin.mjs` | Compiles the guide components for the browser |

## 🔀 Short links

The short links of the original Nexus site (`/gl`, `/gunlancer/bus`, `/vykas`, …)
are defined in two JSON files and built as redirect pages by `src/pages/[...path].astro`.

`src/data/redirects/classes.json`, keyed by class id:

```json
"gunlancer": {
  "aliases": ["gunlance", "warlord", "gl"],
  "legacyGuide": "https://docs.google.com/document/d/…",
  "links": {
    "bus": "https://docs.google.com/document/d/…",
    "sorcsetup": { "url": "https://…", "aliases": ["igniter", "setup"] }
  }
}
```

- `/<class>/`, `/<alias>/` and `/guides/<alias>/` lead to `/guides/<class>/` once the
  class is published, and to `legacyGuide` while it is `incomplete`.
- `links` adds `/<class>/<name>/`; a value is a URL, or an object with extra `aliases`.

`src/data/redirects/links.json` holds site-wide links, `"<name>": "<url>"` → `/<name>/`.

Names are lowercase; the 404 page retries mixed-case URLs (`/GL`) in lowercase.
A destination is an absolute URL or the path of a file in `public/` (e.g. `/raids/vykas.png`).
The build fails if two links share a path, a link clashes with an article or a site
route, a class id is unknown, or a local destination is missing.

## 📖 Documentation

Full documentation: https://docs.astro.build

- [Adding content collections](https://docs.astro.build/en/guides/content-collections/)
- [Working with MDX](https://docs.astro.build/en/guides/integrate-with-mdx/)
- [Astro components](https://docs.astro.build/en/basics/astro-components/)
