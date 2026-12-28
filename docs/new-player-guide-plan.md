# New player guide (`/new`): plan

Status: **design review**. Mockups: `http://localhost:4321/mockups/new/index.html` (`public/mockups/new/`, throwaway, not for commit).

## 1. Home page change

- `src/pages/index.astro`: showcase `scrollCue` → `{ href: '/new/', label: 'New player? Start here' }`.
- Quick links and the article browser stay on the page below the intro (only the cue changes). If you'd rather drop them from home, say so.
- Leave `START_HERE` / `StartHere.astro` alone (still hidden behind `SHOW_START_HERE = false`), or delete them once `/new` exists, since they do the same job.

## 2. Page structure

`/new` is one MDX file, so it can be edited like any article:

```
src/content/newplayer/new.mdx         ← all copy lives here
src/pages/new.astro                   ← renders it with the chosen design's layout
src/components/newplayer/*.astro      ← the components below
```

A separate collection, not `articles`, so the page gets its own full-bleed layout, stays out of the article list, and its frontmatter can carry chapter metadata (accent colour, backdrop clip, cutout) per chapter.

### Content outline (suggestions marked ✚)

Each chapter is its own screen, picked in the side menu (URL hash per chapter, e.g. `/new/#gear`), with previous / next links at the bottom. Mockup: `public/mockups/new/bc.html`.

0. ✚ **Hero / roadmap**: title, one line, four chapter links that double as a progress map.
1. **Class Selection**
   - Framing: "Your in-game build is determined by three different factors", ordered from largest to smallest impact:
     1. Class Selection (weapon, skills, role; changing it means a new character) → link to the new player class selection guide (upcoming, `/new/classes/` placeholder) and the showcase.
     2. Class Specialization (two specs per class, picked in Ark Passive Enlightenment).
     3. Ark Grid (cores fine-tune skills within the spec) → link to Gear Progression's Ark Grid tab.
   - DPS / Support toggle at the top, weighted heavily towards DPS (DPS takes most of the bar). Support shows a smaller placeholder section for now.
   - Visual (DPS): a tree that works as a generic template for every class. Tier labels down the left (1 Class, 2 Specialization, 3 Ark Grid, with impact bars). Big class block at the top (name, emblem, art), the two specs below (name + Ark Passive icon), and each spec's Ark Grid builds at the bottom (signature skill icon + core icons). Hovering any block outlines its full path up and down the tree; a caption reads the path out.
   - Examples below the tree switch the class it shows (Slayer by default; Sorceress, Summoner, Aeromancer), filled from the site's own spec and build content.
   - "Not sure which class to play?" banner links the class guide.
2. **Early Progression**
   - Power passes: what they are, which one to use, what to do right after.
   - Milestone timeline (item level markers: what to do at each).
   - ✚ "Don't waste these" callouts (selection chests, bound mats, early gold sinks).
3. **Gear Progression**
   - One button per system across the top (Honing, Ark Passive, Engravings, Accessories, Ability Stone, Gems, Bracelet, Ark Grid, Cards). No order: players work on all of them at once.
   - Character sheet: armor + weapon on the left, accessories + bracelet on the right, other systems below. Picking a slot or step highlights every slot of that system.
   - Detail panel per system: what it is, numbered "how to approach it" steps, where from / cost, materials used.
4. **Content Guide**
   - Daily / Weekly / Raids / Event picker, mirroring the in-game guide: map icon, name, scope (character / roster), runs, rest bonus, rewards. No item level (being removed from the game).
   - ✚ Roster vs character explainer (why alts matter).
5. **Combat Power**
   - What CP is and what feeds it.
   - Priority ladder: what to upgrade first for the gold.
   - ✚ Common traps (overspending on X early).
6. ✚ **Next steps**: class guide, Ark Grid guide, tier list, Discord (reuses the old Start Here cards).
7. ✚ **Glossary** popovers: ilvl, CP, honing, T4, rest bonus, bound/unbound. Marked in MDX as `<Term>`.

### Content Guide: Season 3.5 update (Dec 2026)

Baseline (decided 2026-12-28): **the Korean servers**, Part 2 "War of the Gods" (12/23 patch). Content, numbers, schedules and reset times follow KR; English names are our own translations until global gets the patch. Daily reset 06:00, weekly reset Wednesday 06:00 (KST).

Sources:

- [Official 12/23 patch notes](https://lostark.game.onstove.com/News/Notice/Views/13623): the primary source; everything below is from here unless marked.
- [Inven pre-patch notice of major changes](https://www.inven.co.kr/board/lostark/4820/9735), [Mokoko daily/weekly guide](https://mokoko.co.kr/guide/homework) (updated 12/27).
- Portia (포피셜) briefings, for strategy rather than facts: [Companions & Adventurer's Requests](https://www.youtube.com/watch?v=-f1BZfb_624), [Why raid now](https://www.youtube.com/watch?v=UMGHElqO0wQ), [Guardian Frontier](https://www.youtube.com/watch?v=LmdmRc1_8JU), [Hell rewards](https://www.youtube.com/watch?v=Na3pD13ybDk), [Winter Showcase review](https://www.youtube.com/watch?v=vCZbFbcAGTw).

**Removed or folded in**

- Removed: Chaos Dungeon, Kurzan Front, Chaos Gate, Battle Arena; rest bonus potions and Sand of Trials.
- Folded into Adventurer's Requests (only reachable there now): Chaos Rift, Guardian Raid (now "Guardian Subjugation"), Ebony Cube, Haal's Hourglass.
- Field Bosses: not removed in the notes (rewards changed, Sevek Atun lost its loot auction), but they're off every schedule: the in-game Scheduled Content tab lists only Adventure Islands and World Boss, and neither Inven's timer nor Mokoko's homework guide lists them. The guide leaves them out.
- Una's Tasks: not in Mokoko's daily list; Inven says daily quests were folded into requests. Left out.

**Facts the section depends on**

- **Reward Combat Power**: a separate stat that sets reward tiers 1–9 for requests, Golden Compass (character), World Boss, guild rewards; the roster's best character sets it for Adventure Islands, Golden Compass (roster), companion exploration. Engravings count if owned, Ark Grid counts its best-ever setup, but gear, gems and Magic Infusion count only as equipped. Gear rewards follow average gear level instead.
- **Adventurer's Requests** (daily, per character): needs item level 1700 and the adventure quest "길이 되는 빛" (which also unlocks companions, Guardian Frontier and companion-mode raids). 6 requests on offer, 5 runs a day; Arkes' Blessing adds 1 per roster, Azena's Blessing 1 Chaos Rift per character.
  - Five kinds: **Quest** (a companion's story quest; Epic and Legendary companions only; costs a run when completed), and four combat kinds, all solo with up to 3 companions and scaled to your gear: **Chaos Rift** (up to 3 companions), **Guardian Subjugation**, **Ebony Cube** (monster waves), **Haal's Hourglass** (bosses back to back) (3 companions required). Combat runs are spent on entry, even if you fail.
  - The content's own clear rewards are replaced by the request's reward; bonus drops (shards, lucky monsters) still happen.
  - Rerolls: 5 a day for crystals, plus 3 free each from PC bang, Arkes' Blessing and Prestige; count and cost are shared by the roster. Rerolling changes the offering companion on every character, but rewards only on the rerolling character.
  - Reputation: 5 reputation clears per roster per day. Reaching a companion's threshold recruits them (Portia: Legendary 150, Epic 100, Rare 50, +10 per clear).
  - Rest bonus: 0.5 per unused run at reset, up to 10. Spending one gives a separate bonus reward (not a multiplier).
  - Adventurer's Union dispatch: after the roster clears 5 requests by hand that day, remaining requests can be completed for gold (bound first) or an item. Rest bonus and bonus drops still apply.
  - Strategy (Portia/Mokoko): first 5 clears on a spare alt, picking by companion; mains pick by reward. Reward priority: gear > tuning stones > engraving recipes.
- **Companion expedition** (roster): subjugation and exploration run idle, even offline, and cap out, so collect on login. Dispatch is a daily: 5 areas, one map each a day.
- **Adventure Islands** (daily, roster): one island a day from a pool of 4, every 30 minutes from 06:30 to 05:30; the reward is once per roster a day. The other 16 old islands became always-open "dynamic islands".
- **Guardian Frontier** (weekly, per character): solo with 3 companions. Seasons of 6 guardians (3 per half), 15 stages each. A fast clear unlocks +1 stage, a perfect clear +2; stages stay unlocked across weeks. Silver entry fee from stage 4. Weekly record reward for your best guardian, by mail at reset. Weekly boss and environment "tasks" change the fight.
- **World Boss** (weekly, roster): once a week for the roster. Tue, Fri, Sun, hourly 11:00–02:00. Item level 1700 and the Sacria main quest "새로운 길 앞에서". Up to 40 per battlefield, cross-server, one shared HP pool. Rewards follow reward Combat Power, so bring your strongest character. Leaving the battlefield still spends the entry.
- **Golden Compass** (weekly; the Showcase's "vault"): missions from normal play earn XP (600 per character, 400 per roster a week). Each 100 XP adds a reward slot that opens next Wednesday; pick one reward. Unclaimed rewards expire after a week. Quantities use the gear you last wore before reset, so log off in your best gear on Tuesday night.
- **Paradise** (weekly, per character): needs item level 1700. Celestial: 5 entries. Hell keys no longer depend on item level; rewards follow reward Combat Power when you open the box, so gems must be slotted in that skill set. Pick fusion materials, accessory mana, armor mana cores, bound gold; never engraving recipes or gems (Portia).
- **Raids**: end content is Belgardin (T4 gear), Serca (T4 accessories), Horizon Cathedral (both). Companion mode: Normal, Hard, Master. Party mode: Hard, Master, Nightmare (Cathedral has no Nightmare). Minimum Combat Power to enter. Gold from **2** clears per character a week (was 3), on up to 6 gold earners; other characters get bound gold. Legion and Kazeros raids no longer give gold (cards and honor rewards only). No loot auctions or first-clear rewards.
- **Toypia** (seasonal): theme park reached by elevator from Peyto, Fermata or Festia, after "울림이 걷힌 뒤" and "페스티아, 설레는 시작!". Minigames: Toype game (guess Toype's move, up to 15 rounds, server-wide prize jar), Survival Chess, lounge Tikatuka, Rosalyn's Stage (draw every two weeks). Played with star candy (2 free top-ups a week under 1,000), two-week rankings. Mystery marbles go into a capsule machine; 5 treasure chests per roster a week, weekly secret-box riddles.
- **Peyto Members**: season pass to 2027-03-24. Adventure Islands, events and Toypia earn Peyto coins (shop, auction) and points (tiers, end-of-season reward).
- **Peyto Snowflake Festival** (event): 3 daily quests per roster for snowflake tokens, which buy companion armory stones.

**Content Guide changes (done in the mockup)**

- Card data: `unlock`, `cpScaled` (CP badge), `instant`, `rerolls`, `kinds[]` (request types), `tips[]`, `warn`, `note`, `facts[]`, `picks`. Item level is never a reward gate.
- **Daily**: Adventurer's Requests with its five kinds; roster group with Companion reputation, Companion expedition and Adventure Island.
- **Weekly**: strip (Wednesday: claim Golden Compass → weekdays: requests, World Boss → weekend: raids, Frontier, Paradise → Tuesday night: log off in best gear). Guardian Frontier, Paradise (Hell), Golden Compass per character; World Boss per roster.
- **Raids**: the three end-content raids with modes and gear type; older raids as one card, no gold.
- **Event**: Peyto Snowflake Festival, Toypia, Peyto Members. Chaos Gate, Field Boss and Event Islands are gone.
- **Elsewhere**: companion growth (armory, levels, which to unlock first) goes in Gear Progression or its own chapter.


### Gearing (Dec 2026)

Chapter 3 is **Gearing**. It is written for players with no history in the game: it explains how things work now and never compares them with older systems. Esther weapons are left out (endgame spending, not for new players). Source: the official 12/23 notes ([notice 13623](https://lostark.game.onstove.com/News/Notice/Views/13623)). Screenshots from those notes are in `public/mockups/new/art/ui/`, item icons from Smilegate's item dictionary in `art/ic/`.

**Layout** (`bc.html#gear`, built from `gearing.js` + `gearing.css`): tabs across the top follow the in-game Character Info window (Equipment, Engravings, Ark Grid, Gems; Profile and Feats skipped). Picking anything shows it with a line to each way you can upgrade it; picking an upgrade explains it in the side panel with steps, materials and the matching in-game screenshot.

| Tab | Pick | Upgrades (branches) |
|---|---|---|
| Equipment | Any of the 16 pieces | **Refine** the piece (+0–5, never fails, raises item level, uses a spare copy + gold) · **Hone** the slot (weapon, gauntlet, armor: +0–25, can fail, Artisan's Energy pity, kept when you swap gear) or **Infuse** the slot (accessories, relic, seal: 3 graded effects, Phase 1–11, kept when you swap gear) · **Reroll effects** (Ancient Fate pieces open one effect slot per refine; reroll with Tuning Stones) |
| Engravings | One of the 5 slots | **Engraving level** (Relic books, 0–4) · **Slot level** (0–7, Engraving Manuals + silver, never fails; slots open at 500/900/1340/1520) |
| Ark Grid | One of the 6 cores | **Core** · **Astrogems** |
| Gems | A skill | **Damage gem** · **Haste gem** (Lv. 1–12; two same-level gems fuse up, three Lv. 10 make a Lv. 11; roster gems are shared by every character) |

**To verify:** the colour of the High infusion grade (no screenshot shows it), whether Relic engraving books still go to 4, and core/astrogem details. English names are our own translations (Refine, Hone, Magic Infusion, Phase, Transmute, Flash, Tuning Stone, Engraving Manual).

## 3. Components (MDX API sketch)

```mdx
<Chapter n={1} title="Class Selection" accent="#a37dd4" clip="gunlancer/combat-readiness" cutout="Warrior/BG_Gunlancer">
  Lede paragraph…

  <RoleToggle>
    <Role name="DPS" share="Most players">
      <BuildTree examples={["slayer", "sorceress", "summoner", "aeromancer"]} guide="/new/classes/" />
    </Role>
    <Role name="Support">Placeholder…</Role>
  </RoleToggle>
</Chapter>

<Chapter n={2} title="Early Progression">
  <PowerPass name="…" ilvl={…}>…</PowerPass>
  <Milestones>
    <Milestone ilvl={1640} title="…">…</Milestone>
  </Milestones>
  <Callout kind="warn">…</Callout>
</Chapter>

<Chapter n={3} title="Content Guide">
  <ContentGuide>
    <Task tab="daily" name="Chaos Rift" icon="Chaos Dungeon" scope="character" runs={2} rest
          rewards={["Destiny Destruction Stone", "Destiny Guardian Stone"]}>Short note</Task>
  </ContentGuide>
</Chapter>

<Chapter n={4} title="Combat Power">
  <CpBreakdown>
    <CpSource name="Item level" weight={90} />
  </CpBreakdown>
  <Priority> 1. … 2. … </Priority>
</Chapter>
```

Icons resolve through the existing `resolveGameIcon` / items registry, so `rewards` takes item names, not URLs. Per-component animation is CSS plus one small shared client script (IntersectionObserver reveal, scroll progress, tabs), with `prefers-reduced-motion` and the showcase's motion toggle respected.

## 4. Design directions

| | A · The Path | B · Stages | C · Codex |
|---|---|---|---|
| Feel | Calm, story-like scroll | Cinematic, matches the showcase | In-game UI / handbook |
| Signature motion | Gold rail fills as you scroll, chapter nodes ignite; 3D layer stack for class systems | Full-bleed gameplay clip + cutout per chapter, letter-stagger titles, accent colour shifts per chapter, particles | Framed windows rise in, orbiting rings diagram, interactive content-guide table (ilvl slider, run pips) |
| Reading comfort | Best | Good (stages are breaks between text) | Good on desktop; side menu collapses on mobile |
| Weight | Light | Heaviest (video per chapter, lazy-played) | Light |
| Mobile | Rail moves to the left edge | Stages shrink to ~50vh, clip → poster | Menu → top tabs |

These can be mixed: e.g. B's chapter openers + A's rail + C's content-guide table.

## 5. Build order (after a direction is picked)

1. Collection + `new.astro` + `Chapter` + hero, home `scrollCue`.
2. Chapter components in order 1 → 4, each with real copy stubs in `new.mdx`.
3. Mobile + reduced motion pass, search index entry, nav link.
4. Remove `public/mockups/`.
