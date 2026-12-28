// Checks the built site (./dist) for the metadata search engines and AI answers read.
// Run after a build: `npm run build && npm run check:seo`. Exits non-zero on the first set of failures.
import { readFileSync } from 'node:fs';

const SITE = 'https://mmaxence.me';
const dist = new URL('../dist/', import.meta.url);
const read = (path) => readFileSync(new URL(`.${path}`, dist), 'utf8');
const failures = [];
const check = (ok, message) => ok || failures.push(message);

const entries = [...read('/sitemap-0.xml').matchAll(/<url>(.*?)<\/url>/gs)].map(([, url]) => ({
  loc: url.match(/<loc>(.*?)<\/loc>/)[1],
  lastmod: url.match(/<lastmod>(.*?)<\/lastmod>/)?.[1],
}));
check(entries.length > 0, 'sitemap has no URLs');

let articles = 0;
for (const { loc, lastmod } of entries) {
  const path = loc.slice(SITE.length);
  const html = read(`${path}index.html`);
  const meta = (property) => html.match(new RegExp(`<meta property="${property}" content="([^"]*)"`))?.[1];
  const nodes = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(([, json]) => JSON.parse(json));
  const node = (type) => nodes.find((n) => n['@type'] === type);

  // A canonical that differs from the served URL sends crawlers through a redirect.
  check(html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] === loc, `${path}: canonical is not the sitemap URL`);
  check(node('Person')?.['@id'] === `${SITE}/#person`, `${path}: Person node has no shared @id`);

  if (meta('og:type') !== 'article') continue;
  articles++;
  const published = meta('article:published_time');
  const modified = meta('article:modified_time');
  const article = node('Article');
  check(article?.author?.['@id'] === node('Person')['@id'], `${path}: article author is not linked to the Person node`);
  check(article?.url === loc, `${path}: Article url is not the sitemap URL`);
  check(article?.datePublished === published, `${path}: datePublished differs from article:published_time`);
  check(article?.dateModified === modified, `${path}: dateModified differs from article:modified_time`);
  check(!modified || modified >= published, `${path}: modified date is before the published date`);
  check(new Date(lastmod ?? NaN).getTime() === new Date(modified ?? published).getTime(), `${path}: sitemap lastmod is not the page's own date`);
}
check(articles > 0, 'no article pages found');

const lastmodOf = (path) => entries.find((e) => e.loc === SITE + path)?.lastmod;
for (const path of ['/', '/blog/', '/deepdives/', '/library/', '/work/']) check(lastmodOf(path), `${path}: listing has no lastmod`);

const llms = read('/llms.txt');
const llmsFull = read('/llms-full.txt');
for (const { loc } of entries) {
  if (!/\/work\/[^/]+\/$/.test(loc)) continue;
  check(llms.includes(`(${loc})`), `llms.txt does not list ${loc}`);
  check(llmsFull.includes(`URL: ${loc}\n`), `llms-full.txt does not carry ${loc}`);
}

if (failures.length) {
  console.error(failures.join('\n'));
  console.error(`\n${failures.length} failure(s) across ${entries.length} URLs`);
  process.exit(1);
}
console.log(`ok: ${entries.length} URLs, ${articles} articles, ${entries.filter((e) => e.lastmod).length} with lastmod`);
