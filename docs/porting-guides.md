# Porting guides from the old site

How to move a guide from the [archive](https://lostark-nexus-archive.pages.dev/) to this site. Aeromancer, Summoner and Slayer were ported this way. Guides that are on Mokokompendium are not ported. The components are documented in the [README](../README.md).

## Steps

1. Run `node scripts/port-guide.mjs <class>`. Read `guide.txt` (the old guide with named icons) and `report.txt` (names that don't exist, conflicting tripods, lost images). Both are in `node_modules/.cache/port-guide/<class>/`.
2. Write the builds, following the rules below.
3. Run `node scripts/port-guide.mjs <class> --check`. Each listed skill row must be a deliberate correction or on the "not ported" list.
4. Run `npm run build`. The only acceptable new warnings are `N skills named …` for skills of the same class.
5. Look at the class page and every build in the browser, on desktop and phone width.
6. List what was lost, corrected or unclear for the guide's editor.

## Files

| File | Content |
| :-- | :-- |
| `classes/<class>.yaml` | Remove `incomplete`, set `editors` and the community `note` (copy it from Aeromancer) |
| `specs/<class>/<spec>.yaml` | Remove `incomplete`, set `defaultBuild`. `tagline` is the spec's summary sentence from the old comparison table |
| `specs/<class>/<spec>.shared.mdx` | Basics for specs with several builds: pros and cons, "How does my identity work?" |
| `builds/<class>/<spec>/<build>.mdx` | One file per Ark Grid build. `lastUpdated` is the old guide's date |
| `chaos/<class>.mdx` | Chaos Dungeon build: skills and awakening only, **no engravings** |

Delete the `placeholder.mdx` files. A spec with no content in the old guide stays `incomplete`.

The strongest or recommended build gets `order: 1` and is the `defaultBuild`. Its card shows a "Recommended" badge, so the summary shouldn't say it again.

## Sections of a build

Use this order and these ids, because the side nav jumps to the same section when the reader switches builds.

| Section (`id`) | Old block | Notes |
| :-- | :-- | :-- |
| Overview (`overview`) | text about the build | Single-build specs put the basics here |
| Party Synergies (`synergy`) | notes, skill rows | In **every** build, see below |
| Ark Passives (`ark-passives`) | `ark_passives` | `ArkGrid`. Several setups: `Tabs` and `Panel` |
| Engravings (`engravings`) | `engravings` | `### Core Engravings`, then `### Pick One`. Name the recommended ones |
| Skills (`skills`) | `skills` | One `Sub` and `SkillGrid` per group |
| T Skill & Awakening (`awakening`) | `hyper_awakening` | `SkillCard` with `level="T Skill"`, `"Awakening"`, `"Hyper Awakening"` |
| Gems (`gems`) | `gems` | Two `GemRow`s. Name optional gems in the text |
| Ark Grid (`ark-grid`) | `ark_grid` | `ArkCores` with the first option, and the rest in a `NoteBox`: minimum points, core priority, alternatives |
| Rotation (`rotation`) | `rotations`, `dps` | Leave it out if nothing survives |
| FAQ (`faq`) | text | Only the questions that apply to this build, repeated in each one |
| Useful Links (`useful-links`) | text | |

Skill codes go in `SkillCodes`, above the first section.

### Party Synergies

Same format as Souleater: one `SynergyBox` per effect, with each skill and its duration. The old notes go in a `NoteBox` below. If the old guide has no synergy section, take the effect and duration from the tripods it picks (`src/data/tripods.json`). Never put synergies in the shared basics.

### Rotations and charts

Most images of the old site are gone. `report.txt` lists the ones that survived.

- A surviving rotation image becomes `RotationCard`s, with the text in the image as `desc` or a `NoteBox`.
- A surviving DPS chart becomes a `DpsDistribution`.
- If an image is lost, port the text that went with it and leave a hidden `{/* TODO (editor): … */}` comment. Don't guess the content.

### Not ported

"Pre Ark Grid" variants (unless the row also names a current build), "Paradise" builds, and links to the legacy Google Docs.

## Writing

- Keep the author's wording and humour. Fix typos, names and references to things that no longer exist, such as "see the table at the top".
- Write every skill, tripod, core, engraving, passive and item mention as its component, so it gets an icon and tooltip.
- Never invent numbers, ratings or priorities. Leave `ratings` out if the old guide has none.
- A node written as `X/30` is flexible. Keep the `X` and say what it depends on.

### When the old guide contradicts itself

| Conflict | What to do |
| :-- | :-- |
| Tripod icon and number disagree | Look for the answer in the notes. Otherwise use the icon, which is what readers saw |
| The icon belongs to another skill | Use the number |
| A core is listed in the wrong slot | Leave it out and report it |
| A core or note requires another tripod | Use the required tripod |

Report each of these to the editor.

### Names

Game data wins over the old guide. The script reports unknown names. Known renames:

| Old | Now |
| :-- | :-- |
| Critical (stat) | Crit |
| Judgement | Judgment |
| Annealing | Training |
| Standing Strike | Standing Striker |
| Dazzling Day | Dazzling Days |
| Igna Breath | Igna's Breath |

Some passives exist in several classes, such as Instant Spell, Unleashed Power, Release Potential and Transcendent Power. Pin them: `<ArkItem label="Instant Spell" class="Summoner" value="2/3" />`. The Aeromancer node Swiftness needs the same, or it resolves to the stat.

### MDX pitfalls

- Inside components, keep Markdown and the component's own tags flush left, with a blank line above and below. An indented `</NoteBox>` after a list becomes part of the list, and the build fails with `Parse error` or silently garbles the component.
- Write "less than 1%": `<1%` breaks the build, and so does a literal `{`.
- FAQ questions are plain text, without components.
- `Panel` ids aren't prefixed per build like `Section` ids are. Start them with the build (`cc-standard`).
- Shared basics use `###` headings, not `Section` or `Sub`.
- A list in a `TableCell` needs blank lines around it, even with one item.
- `GemRow type="dmg"` joins skills with `>`, `type="cdr"` with `=`. If the old guide ranks the cooldown gems, use `{ skill: 'Rage', sep: '>' }`.

## Status

| Guide | State |
| :-- | :-- |
| Bard, Aeromancer, Summoner | Ported |
| Sorceress | Ported. Reflux (Insta ED, Palpatine) and Igniter (Triple Doomsday, Swiftniter). Insta PS/Explo was removed on request. The rotation and DPS images are icon-only, so they are TODOs, and there is no chaos build |
| Wildsoul | Ported. Ferality (413, Bear, 323) and Phantom Beast Awakening (Spiral, Crow), plus the chaos build. The rotation and DPS images are lost, and the old guide's "biggest punch" ark grid combo has no skills, so it is not ported |
| Artist | Ported. Full Bloom Standard and Recurrence Single Calligrapher and Unstoppable Harmony. Recurrence "Pre Ark Grid" is not ported. Unstoppable Harmony has no ark passives in the old guide, and all DPS images are lost |
| Arcanist | Ported. Grace of the Empress (Lightstream) and Order of the Emperor (Standard, Spineflower), plus the chaos build. Cards use `ArcanaCard` (`inline` in prose). The FAQ, two rotation images and the DPS images are lost, so they are TODOs. Spineflower's skill is named Dancing of Spineflower in the game data |
| Slayer | Ported, without Predator 111 and 211 / 222 (not viable) and Punisher 222 (not played). `--check` lists the Predator "Standard" skills as missing |
| Wardancer, Shadowhunter | On Mokokompendium, do not port |
| Artillerist | Ported from Mokokompendium, not from the archive. Barrage Enhancement (Bombardier Tank) and Firepower Enhancement (Single Cycle Kindle, called Jumper Kindle on Mokokompendium). The archive's 3-1-3 build, also called Single Cycle Kindle, and its chaos build are not ported, and `--check` lists their skills as missing |
| Valkyrie | Complete in the archive |
| Paladin | Blessed Aura is complete, Judgment has no skills |
| Gunslinger | Peacemaker ported from Mokokompendium, not from the archive (Echoes of the Banquet only, Eye of the Tigress was removed on request). Time to Hunt is empty in both. The archive's chaos build has no tripods and is not ported |
| Glaivier | No skills for either spec |
| Soulfist, Destroyer | Only a link to a legacy Google Doc |
