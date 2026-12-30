/** `astro:assets` in the preview. Images there have plain URLs, so the optimizing <Image> is never used. */
export function Image(): never {
  throw new Error('The preview only draws images from URLs');
}
