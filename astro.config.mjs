// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import { satteri } from '@astrojs/markdown-satteri';
import buildIdsPlugin from './src/lib/build-ids-plugin.mjs';

// https://astro.build/config
export default defineConfig({
  markdown: {
    processor: satteri({ mdastPlugins: [buildIdsPlugin] }),
  },
  integrations: [mdx()],
  // The class showcase moved to the home page.
  redirects: {
    '/classes': '/',
  },
});
