/** Platforms a creator can link to, with the label and main button text shown on `/creators/`. */
export const CREATOR_PLATFORMS = {
  youtube: { label: 'YouTube', cta: 'Watch on YouTube', color: '#ff3b3b' },
  twitch: { label: 'Twitch', cta: 'Watch on Twitch', color: '#9146ff' },
  chzzk: { label: 'CHZZK', cta: 'Watch on CHZZK', color: '#00ffa3' },
  kick: { label: 'Kick', cta: 'Watch on Kick', color: '#53fc18' },
  tiktok: { label: 'TikTok', cta: 'Watch on TikTok', color: '#25f4ee' },
  x: { label: 'X', cta: 'Follow on X', color: '#e8eaf5' },
  discord: { label: 'Discord', cta: 'Join their Discord', color: '#5865f2' },
} as const;
export type CreatorPlatform = keyof typeof CREATOR_PLATFORMS;
export const creatorPlatforms = Object.keys(CREATOR_PLATFORMS) as [CreatorPlatform, ...CreatorPlatform[]];

/** Languages of creator content, in filter order. The first is shown by default. */
export const CREATOR_LANGUAGES = { en: 'English', ko: 'Korean', es: 'Spanish' } as const;
export type CreatorLanguage = keyof typeof CREATOR_LANGUAGES;
export const creatorLanguages = Object.keys(CREATOR_LANGUAGES) as [CreatorLanguage, ...CreatorLanguage[]];
export const DEFAULT_CREATOR_LANGUAGE: CreatorLanguage = creatorLanguages[0];
