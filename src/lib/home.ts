/**
 * Data for the home page (`/`): articles, showcase classes, the new-player
 * track and the quick links.
 */
import { articleHref, formatArticleDate } from './articles';
import { getPublishedArticles } from './published';
import { plainText } from './richText';
import { getShowcaseGroups, type ShowcaseClass, type ShowcaseGroup } from './showcase';
import { img } from './skills';

export const DISCORD_URL = 'https://discord.com/invite/pszZK9pEaf';
export const REPO_URL = 'https://github.com/Sortiarius/lostark-nexus';

/** Show the Contributors button in the footer. Off for now; flip to bring it back. */
export const SHOW_CONTRIBUTORS = false;

export interface Contributor {
  name: string;
  /** What they worked on, shown under the name, e.g. "Guides". */
  role?: string;
  /** Optional profile link (Discord, YouTube, Twitch…). */
  href?: string;
}

/** People credited in the footer's Contributors panel, in display order. */
export const CONTRIBUTORS: Contributor[] = [
  { name: 'Vanguard', role: 'Site & guides' },
];

export interface HomeArticle {
  href: string;
  title: string;
  summary: string;
  image?: string;
  tags: string[];
  date: string;
  navGroup?: string;
}

export interface StartStep {
  title: string;
  text: string;
  href: string;
  cta: string;
  /** Picture in the step's badge. `mask` paints a one-colour shape (crests, emblems) in gold. */
  icon: { src: string; mask?: boolean } | 'discord';
  external?: boolean;
}

export interface QuickLink {
  /** Key under which a favourite is saved in the visitor's browser: keep it when renaming the link. */
  id: string;
  title: string;
  /** Small label under the title, as on the original site, e.g. "Calculator". */
  kind: string;
  /** Background picture. */
  image?: string;
  /** Left out for tools that are not on this site yet: the card shows "Soon". */
  href?: string;
  external?: boolean;
}

/** "New Player? Start Here", in order. `#top` is the showcase at the top of the home page. */
export const START_HERE: StartStep[] = [
  {
    title: 'Pick a class',
    text: 'Watch every class in action and find the playstyle that clicks with you.',
    href: '#top',
    cta: 'Browse the showcase',
    icon: { src: '/images/showcase/groups/warriors.webp', mask: true },
  },
  {
    title: 'Read your class guide',
    text: 'Specs, builds, skill trees and rotations, maintained by class mentors. Open it from the showcase with View guide.',
    href: '#top',
    cta: 'Find your guide',
    icon: { src: '/images/engravings/Grudge.webp' },
  },
  {
    title: 'Learn the Ark Grid',
    text: 'How cores and gems work, and how to plan your grid from day one.',
    href: '/ark-grid/',
    cta: 'Ark Grid basics',
    icon: { src: '/images/cores/LOA_Core_Order_Sun.webp' },
  },
  // The tier list step comes back with the updated tier list (`incomplete` in its article for now):
  // { title: 'Check the tier list', text: 'Where each spec stands right now, with notes on why.',
  //   href: '/tier-list/', cta: 'See the tier list', icon: { src: '/images/gems/dmggem.webp' } },
  {
    title: 'Ask the community',
    text: 'Stuck on something? Mentors and veterans answer questions every day.',
    href: DISCORD_URL,
    cta: 'Join the Discord',
    icon: 'discord',
    external: true,
  },
];

const tile = (id: string) => `/images/showcase/tiles/${id}.webp`;

/** Tools and hubs, in their order before favourites. Entries without `href` mirror the original site's tools that are not ported yet. */
export const QUICK_LINKS: QuickLink[] = [
  // Hidden until the tier list is updated for the next patch:
  // { id: 'tier-list', title: 'Tier List', kind: 'Community', image: '/images/articles/07.jpg', href: '/tier-list/' },
  { id: 'ark-grid', title: 'Ark Grid', kind: 'Guide', image: '/images/articles/06.jpg', href: '/ark-grid/' },
  { id: 'discord', title: 'Discord', kind: 'Community', image: '/images/articles/08.jpg', href: DISCORD_URL, external: true },
  { id: 'creators', title: 'Content Creators', kind: 'Community', image: tile('artist'), href: '/creators/' },
  { id: 'logs', title: 'Logs', kind: 'The Bible', image: tile('sharpshooter'), href: 'https://lostark.bible', external: true },
  { id: 'mokokompendium', title: 'Mokokompendium', kind: 'Class Guides', image: tile('bard'), href: 'https://mokokompendium.pages.dev/', external: true },
  { id: 'honing-forecast', title: 'Honing Forecast', kind: 'Calculator', image: '/images/articles/09.jpg', href: 'https://honing-forecast.pages.dev/', external: true },
  {
    id: 'raids',
    title: 'Raids',
    kind: 'Database',
    image: tile('slayer'),
    href: 'https://docs.google.com/spreadsheets/d/19r5A56C8USONYF3AHfCZ8TLgrHuzenEuYH9I21OpTQo/edit?gid=1941914294#gid=1941914294',
    external: true,
  },
  { id: 'combat-power', title: 'Combat Power', kind: 'Simulator', image: tile('sorceress'), href: 'https://loa-sim.vercel.app/', external: true },
  { id: 'paradise', title: 'Paradise', kind: 'Database', image: tile('wildsoul'), href: 'https://vairgrys.fyi/', external: true },
  // Not updated for the coming season yet: add its href (https://thejunglewalrus.github.io/hell-rewards-picker/) once it is.
  { id: 'hell-rewards', title: 'Hell Rewards', kind: 'Calculator', image: tile('reaper') },
];

export interface HomeData {
  articles: HomeArticle[];
  groups: ShowcaseGroup[];
  classes: ShowcaseClass[];
  specCount: number;
  buildCount: number;
}

export async function getHomeData(): Promise<HomeData> {
  const [published, groups] = await Promise.all([getPublishedArticles(), getShowcaseGroups()]);
  const classes = groups.flatMap((group) => group.classes);

  const articles = published.filter((article) => !article.data.hidden).map((article) => ({
    href: articleHref(article),
    title: article.data.title,
    summary: plainText(article.data.summary ?? article.data.description ?? ''),
    image: article.data.heroImage ? img(article.data.heroImage) : undefined,
    tags: article.data.tags,
    date: formatArticleDate(article.data.date),
    navGroup: article.data.navGroup,
  }));

  const specs = classes.flatMap((cls) => cls.specs);
  return {
    articles,
    groups,
    classes,
    specCount: specs.length,
    buildCount: specs.reduce((sum, spec) => sum + spec.builds.length, 0),
  };
}
