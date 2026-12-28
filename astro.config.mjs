// @ts-check
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';

// Sitemap dates. The sitemap is written after the pages, so each date is read back from
// the page that declares it: `article:modified_time` (the author-set `updated`), else
// `article:published_time`. A listing takes the newest publication date among the posts
// it shows. A page with no dated content (about, timeline, press) gets no lastmod: never a
// build or commit time.
// ponytail: reads ./dist, the default outDir. Pass the hook's `dir` through if outDir changes.
const dist = new URL('./dist/', import.meta.url);
/** @param {string} pathname @param {'modified' | 'published'} kind */
const articleTime = (pathname, kind) => {
  const file = new URL(`.${pathname}index.html`, dist);
  if (!existsSync(file)) return undefined;
  return readFileSync(file, 'utf8').match(new RegExp(`<meta property="article:${kind}_time" content="([^"]+)"`))?.[1];
};
/** @type {Record<string, string | undefined>} */
const newestBySection = {};
/** @param {string} section */
const newestPublished = (section) =>
  (newestBySection[section] ??= readdirSync(new URL(`./${section}/`, dist))
    .map((slug) => articleTime(`/${section}/${slug}/`, 'published'))
    .filter(Boolean)
    .sort()
    .at(-1));
/** @param {string} pathname */
const lastmod = (pathname) => {
  const listing = pathname.match(/^\/(blog|deepdives|library|work)\/(\d+\/)?$/);
  if (listing) return newestPublished(listing[1]);
  // The home page lists the latest blog posts and the featured deep dive.
  if (pathname === '/') return [newestPublished('blog'), newestPublished('deepdives')].filter(Boolean).sort().at(-1);
  return articleTime(pathname, 'modified') ?? articleTime(pathname, 'published');
};

// Case studies in llms-full.txt. Their text lives in the page components, so it is read back
// from the built pages: the file says what the page says. They are taken in the order llms.txt
// lists them, with its title, years and summary. Inside a figure only the caption is kept: the
// demo around it is not prose.
// ponytail: regular expressions over the built HTML, enough for the story pages as they are.
// Use an HTML parser if stories gain tables or lists inside lists.
const decode = (/** @type {string} */ text) =>
  text
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, hex, code) => String.fromCodePoint(parseInt(code, hex ? 16 : 10)))
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' })[name]);
const storyText = (/** @type {string} */ html) =>
  [
    ...(html.match(/<main id="work-story-content"[\s\S]*?<\/main>/)?.[0] ?? '')
      .replace(/<(script|style|svg|nav|button|pre)\b[\s\S]*?<\/\1>/g, '')
      .replace(/<figure\b[\s\S]*?<\/figure>/g, (figure) => (figure.match(/<figcaption\b[\s\S]*?<\/figcaption>/g) ?? []).join(''))
      .matchAll(/<(h[1-4]|p|li|figcaption|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/g),
  ]
    .map(([, tag, inner]) => {
      // A tag inside a word is inline. Any other tag, a line break included, separates words.
      const text = decode(inner.replace(/(?<=\p{L})<(?!br\b)[^>]+>(?=\p{L})/gu, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').replace(/ ([.,;:!?)])/g, '$1').trim();
      if (!text) return '';
      if (tag[0] === 'h') return `${tag < 'h3' ? '####' : '#####'} ${text}`;
      return tag === 'li' ? `- ${text}` : tag === 'figcaption' ? `Figure: ${text}` : text;
    })
    .filter(Boolean)
    .join('\n\n');
/** @type {import('astro').AstroIntegration} */
const workInLlmsFull = {
  name: 'work-in-llms-full',
  hooks: {
    'astro:build:done': () => {
      const file = new URL('./llms-full.txt', dist);
      const full = readFileSync(file, 'utf8');
      const listed = readFileSync(new URL('./llms.txt', dist), 'utf8').matchAll(/^- \[(.+?)\]\((https:\/\/mmaxence\.me(\/work\/[^/)]+\/))\) \((.+?)\): (.+)$/gm);
      const stories = [...listed].map(([, title, url, pathname, years, summary]) => {
        const date = articleTime(pathname, 'published')?.slice(0, 10);
        const text = storyText(readFileSync(new URL(`.${pathname}index.html`, dist), 'utf8'));
        return `### ${title}\n\nYears: ${years}\n${date ? `Date: ${date}\n` : ''}URL: ${url}\nSummary: ${summary}\n\n${text}\n\n---\n\n`;
      });
      // Before the first section, so the case studies lead the file.
      const at = full.indexOf('\n## ') + 1;
      writeFileSync(file, `${full.slice(0, at)}## Work (case studies)\n\n${stories.join('')}${full.slice(at)}`);
    },
  },
};

// https://astro.build/config
export default defineConfig({
  site: 'https://mmaxence.me', // Your custom domain
  base: '/', // Base path for GitHub Pages (use '/' for root or '/repo-name' for project pages)
  integrations: [
    react(),
    mdx(),
    sitemap({
      serialize(item) {
        const date = lastmod(new URL(item.url).pathname);
        return date ? { ...item, lastmod: date } : item;
      },
    }),
    workInLlmsFull,
  ],
  output: 'static', // Static site generation for GitHub Pages
  vite: {
    // Builds must not replace the React runtime used by a running dev server.
    cacheDir: `./node_modules/.vite/${process.env.NODE_ENV === 'production' ? 'production' : 'development'}`,
  },
});
