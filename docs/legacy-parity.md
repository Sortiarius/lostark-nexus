# Legacy site parity checklist

What [lostark.nexus](https://lostark.nexus) (the Next.js site) has that this site does not, as of 2026-12-27. Tick items as they are ported, or mark them `won't port` with a reason.

**Won't port** (decided 2026-12-27): the About page and its contributors wall, the Patreon link, the General Info, Progression and Utility home sections (the game rework removes most of those systems), and the class extra links on class cards (they go into the new guides as each one is written).

Already at parity, so not listed below: every class alias and legacy guide redirect, every class sub-link redirect, 119 of 121 site-wide short links, the raid and info images in `public/raids/` and `public/info/`, the fan-site disclaimer, the Discord link and quick-link favourites.

## 1. Pages

- [x] **Content creators page** (new, not on the old site): `/creators/`, one YAML file per creator in `src/content/creators/` (see `_template.yaml`). Linked from the Guides menu under Community.
- [ ] **Looking for group page** (`/lfg/`): 10 Discord server cards with a name, a category and region tags. All 10 already have short links in `links.json`.

  | Card | Category | Tags | Short link |
  | :-- | :-- | :-- | :-- |
  | Nexus | Help and Info | nexus, mentors | `/nexus` |
  | Community | Social Hub | global | `/community` |
  | Amazon Games | Game Support | global, official | `/amazongames` |
  | Hell Academy | Inferno | global | `/hellacademy` |
  | Lost Ark LFG | Learning | global | `/lostarklfg` |
  | Loot Heroes | Learning | na east | `/lootheroes` |
  | Lost Mokokos | Learning | na west | `/lostmokokos` |
  | Mokoko Elp | Learning | europe | `/mokokoelp` |
  | Mokoko Mentors | Learning | german | `/mokokomentors` |
  | Lokokos | Learning | europe | `/lokokos` |

## 2. Home page: Quick Links

The old site has 8 quick links. This site shows 8, but 4 of them are "Soon" with no link, and 3 old ones are missing.

- [x] Give the "Soon" cards the links the old site used:
  - [x] Honing Forecast → `https://honing-forecast.pages.dev/`
  - [x] Raids → raids Google Sheet (`/raids` short link)
  - [x] Combat Power → `https://loa-sim.vercel.app/`
  - [ ] Hell Rewards → `https://thejunglewalrus.github.io/hell-rewards-picker/`. On hold until the tool is updated for the next season.
- [x] Missing cards:
  - [x] Logs ("The Bible") → `https://lostark.bible`
  - [x] Mokokompendium (Class Guides) → `https://mokokompendium.pages.dev/`
  - [x] Paradise (Database) → `https://vairgrys.fyi/` (Sekwah's new site; the `/paradise` short link points there too)
- [x] Ark Grid opens the `/ark-grid/` guide. The astrogem calculator is at the `/astrogems` short link.

## 3. Home page: missing sections

Each old card goes to the short link with the card's name in lowercase and without spaces (for example "Card XP" → `/cardxp`). Every destination below already exists in `links.json` unless marked **missing**.

### Raids (25 cards)

- [ ] Raid Rewards (Materials) · Gold Rewards (Income) · Solo Raids · Guardian (Daily) · Abyss Raids (Weekly) · Dungeons (Weekly)
- [ ] Raid overview cards with cheat-sheet images: Valtan, Vykas, Kakul Saydon, Brelshaza, Kayangel, Akkan, Ivory Tower, Thaemine, Echidna, Behemoth, Aegir, Brelshaza 2, Mordum, Tarkal, Armoche, Kazeros, Serca, Horizon Cathedral, Belgardin
  - Card tags: Legion / Kazeros / Epic / Assault / Shadow Raid, Abyssal Dungeon. The backgrounds were `/RaidBackgrounds/*.png` on the old site.
  - Belgardin has no link on the old site either, so it is a dead card.

## 4. Short links

- [ ] `/guardian` → `https://maxroll.gg/lost-ark/category/guardian-raids` (`/guardians` exists, but the old Guardian card used the singular)
- [ ] `/horizoncathedral` → `/raids/horizon.png`. The image is also missing from `public/raids/`.

## 5. Class guides still served from elsewhere

These classes are `incomplete` here, so their links still go to the old guides. Per `porting-guides.md`, guides on Mokokompendium are not ported.

| Class | Current destination |
| :-- | :-- |
| Berserker, Paladin, Sharpshooter | Nexus archive |
| Destroyer, Glaivier, Shadowhunter, Soulfist, Valkyrie, Wardancer | Mokokompendium |
| Breaker, Deadeye, Dimensionalist, Guardian Knight, Machinist, Reaper, Striker | Google Docs |
| Deathblade | interlockme.github.io |

## 6. Site chrome and cutover

- [ ] Header or footer link to Looking for group (Content creators is in the Guides menu)
- [ ] Analytics: the old site runs Google Analytics (`G-5W1CDZSE1T`). Decide whether to keep it.
- [ ] Ads: the old site loads Google AdSense (`ca-pub-3427806144475161`). Decide whether to keep it.
- [ ] `astro.config.mjs` `site` is `https://makenomistakes.pages.dev`. Change it to `https://www.lostark.nexus` (the old canonical host) before cutover, or canonical and OG URLs will point to the wrong domain.
- [ ] Meta: the old title is "Lost Ark Nexus - Lost Ark Class & Raid Guides", with `theme-color` `#391A84`, an `apple-touch-icon`, and the description "dynamic hub for community-driven Lost Ark class guides, raid guides, and more." The home page here has none of these.
- [ ] Check that `www.` → apex (or the reverse) and trailing-slash redirects behave like the old site (it answers 308 to add the slash).
