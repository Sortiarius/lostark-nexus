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
