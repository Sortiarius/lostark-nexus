// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import { satteri } from '@astrojs/markdown-satteri';
import buildIdsPlugin from './src/lib/build-ids-plugin.mjs';
import guideComponents from './src/lib/guide-components-plugin.mjs';

// https://astro.build/config
export default defineConfig({
  // Absolute URLs (link previews, canonical links) are built from this.
  site: 'https://makenomistakes.pages.dev',
  markdown: {
    processor: satteri({ mdastPlugins: [buildIdsPlugin] }),
  },
  integrations: [mdx()],
  vite: { plugins: [guideComponents()] },
  experimental: {
    // Themed redirect page for every redirect: src/pages/3xx.astro.
    redirectPage: true,
  },
  // The class showcase moved to the home page.
  redirects: {
    '/classes': '/',
  },
});
