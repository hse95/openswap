#!/usr/bin/env node
// Builds the static site into dist/. No dependencies: `node scripts/build.mjs`.
import { readFile, writeFile, mkdir, cp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as R from '../src/render.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFile(join(root, p), 'utf8');
const dist = join(root, 'dist');

const site = JSON.parse(await read('data/site.json'));
const db = JSON.parse(await read('data/tools.json'));
const { validate } = await import('./validate.mjs');
const problems = validate(db, site);
if (problems.length) {
  console.error('data/tools.json has problems:\n- ' + problems.join('\n- '));
  process.exit(1);
}

const catLabel = Object.fromEntries(site.categories.map((c) => [c.id, c.label]));
const tools = db.tools;
const altCount = tools.reduce((n, t) => n + t.alternatives.length, 0);
const altNames = new Set(tools.flatMap((t) => t.alternatives.map((a) => a.name)));
const programCount = tools.reduce((n, t) => n + 1 + (t.also || []).length, 0);
const basePath = new URL(site.url).pathname;

const now = process.env.BUILD_DATE ? new Date(process.env.BUILD_DATE) : new Date();
const buildIso = now.toISOString().slice(0, 10);
const buildDate = now.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

const partials = await read('src/partials.html');
const part = (name) => partials.match(new RegExp(`<!--${name}-->([\\s\\S]*?)<!--/${name}-->`))[1].trim();

const css = (await read('src/styles.css')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*\n/g, '\n');
const renderSrc = (await read('src/render.js')).replace(/^export /gm, '');
const js = renderSrc + '\n' + (await read('src/app.js'));

const groups = site.categories
  .map((c) => {
    const list = tools.filter((t) => t.category === c.id);
    if (!list.length) return '';
    return `
    <section class="group" data-cat="${c.id}" aria-labelledby="g-${c.id}">
      <h2 id="g-${c.id}">${R.esc(c.label)} <small>${list.length}</small></h2>
      <ul class="grid">${list.map((t, i) => R.tile(t, t.alternatives, c.label).replace('<li class="tile"', i === list.length - 1 ? '<li class="tile last"' : '<li class="tile"')).join('')}
      </ul>
    </section>`;
  })
  .join('\n');

const usedCats = site.categories.filter((c) => tools.some((t) => t.category === c.id));
const chips = usedCats.map((c) => `<button class="chip" type="button" data-cat="${c.id}" aria-pressed="false">${R.esc(c.label)}</button>`).join('\n      ');

// Data shipped to the page: only what the page shows.
const pageData = {
  site: { repo: site.repo },
  categories: usedCats,
  altCount: altNames.size,
  programCount,
  tools: tools.map((t) => ({
    id: t.id, name: t.name, also: t.also || [], vendor: t.vendor, aliases: t.aliases, category: t.category, description: t.description,
    alternatives: t.alternatives.map((a) => ({
      name: a.name, url: a.url, repo_url: a.repo_url, description: a.description, license: a.license,
      platforms: a.platforms, web: !!a.web, launch_url: a.launch_url || null, mcp: !!a.mcp, ai_built: !!a.ai_built,
      status: a.status, stars: a.stars ?? null, last_updated: a.last_updated || null, notes: a.notes || '',
      image: a.image ? { src: a.image.src, alt: a.image.alt, credit: a.image.credit, width: a.image.width, height: a.image.height } : null,
    })),
  })),
};

function fill(tpl, rootPath) {
  const vars = {
    CSS: css.replace('FONT_URL', rootPath + 'fonts/bricolage-grotesque-latin.woff2'),
    JS: js,
    SPRITE: part('SPRITE'),
    HEADER: part('HEADER'),
    FOOTER: part('FOOTER'),
    GROUPS: groups,
    CAT_CHIPS: chips,
    DATA: JSON.stringify(pageData).replace(/</g, '\\u003c'),
    TOOL_COUNT: String(programCount),
    ALT_COUNT: String(altNames.size),
  };
  let out = tpl;
  for (let pass = 0; pass < 2; pass++) {
    out = out.replace(/\{\{(CSS|JS|SPRITE|HEADER|FOOTER|GROUPS|CAT_CHIPS|DATA|TOOL_COUNT|ALT_COUNT)\}\}/g, (_, k) => vars[k]);
  }
  const creditHtml = R.esc(site.credit).replace(site.email, `<a href="mailto:${site.email}">${site.email}</a>`);
  const small = { ROOT: rootPath, REPO: site.repo, URL: site.url, EMAIL: site.email, CREDIT_HTML: creditHtml, BUILD_ISO: buildIso, BUILD_DATE: buildDate };
  // Small values are filled last and never inside the inlined data or scripts.
  return out.replace(/\{\{(ROOT|REPO|URL|EMAIL|CREDIT_HTML|BUILD_ISO|BUILD_DATE)\}\}/g, (_, k) => small[k]);
}


await rm(dist, { recursive: true, force: true });
await mkdir(join(dist, 'legal'), { recursive: true });
await mkdir(join(dist, 'data'), { recursive: true });
await writeFile(join(dist, 'index.html'), fill(await read('src/index.html'), './'));
await writeFile(join(dist, 'legal', 'index.html'), fill(await read('src/legal.html'), '../'));
const notFound = fill(await read('src/legal.html'), basePath)
  .replace(/<article[\s\S]*<\/article>/, `<article class="prose" id="tools"><h1>Page not found</h1><p>That page does not exist. <a href="${basePath}">Go to the tools</a>.</p></article>`)
  .replace(/\.\.\/(assets|fonts)\//g, `${basePath}$1/`)
  .replace(/<link rel="canonical"[^>]*>/, '<meta name="robots" content="noindex">')
  .replace('<title>Legal notice | OpenSwap</title>', '<title>Page not found | OpenSwap</title>');
await writeFile(join(dist, '404.html'), notFound);
await writeFile(join(dist, 'data', 'tools.json'), JSON.stringify({ updated: buildIso, tools }, null, 2));
await writeFile(join(dist, '.nojekyll'), '');
await writeFile(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${site.url}sitemap.xml\n`);
await writeFile(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${site.url}</loc><lastmod>${buildIso}</lastmod></url>\n  <url><loc>${site.url}legal/</loc><lastmod>${buildIso}</lastmod></url>\n</urlset>\n`);
await cp(join(root, 'fonts'), join(dist, 'fonts'), { recursive: true });
if (existsSync(join(root, 'assets'))) await cp(join(root, 'assets'), join(dist, 'assets'), { recursive: true });

console.log(`Built dist/: ${tools.length} tiles covering ${programCount} programs, ${altNames.size} distinct alternatives (${altCount} listings), ${buildDate}.`);
