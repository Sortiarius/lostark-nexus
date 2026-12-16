/** Distance from the viewport top at which a section counts as reached. Just over its scroll margin. */
const REACHED_OFFSET = 100;

/** Table of contents links of the build being shown. */
export function activeSectionLinks(): HTMLAnchorElement[] {
  return Array.from(
    document.querySelectorAll<HTMLAnchorElement>('.contents-sections:not([hidden]) .side-nav-link'),
  );
}

/**
 * Link of the section being read, or undefined above the first one. At the bottom of the
 * page that is the last section, which may be too short to ever reach the top.
 */
export function currentSectionLink(links: HTMLAnchorElement[]): HTMLAnchorElement | undefined {
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  if (maxScroll > 0 && window.scrollY >= maxScroll - 2) return links.at(-1);

  return links.findLast((link) => {
    const section = document.getElementById(link.getAttribute('href')!.slice(1));
    return section !== null && section.getBoundingClientRect().top <= REACHED_OFFSET;
  });
}
