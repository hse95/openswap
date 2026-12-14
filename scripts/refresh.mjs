#!/usr/bin/env node
// Weekly check. For every alternative in data/tools.json:
//   - checks that its links still answer,
//   - refreshes GitHub stars and last-activity date,
//   - flags archived projects, projects with no pushes in 12 months, and license changes.
// It rewrites data/tools.json (stars and dates only) and writes refresh-report.md.
// It never changes a license, a status or an order: a person reviews the pull request.
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = join(root, 'data/tools.json');
const db = JSON.parse(await readFile(file, 'utf8'));
const before = JSON.stringify(db);
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const UA = 'openswap-link-check (+https://github.com/hse95/openswap)';
const today = new Date();
const yearAgo = new Date(today); yearAgo.setFullYear(today.getFullYear() - 1);

async function fetchT(url, opts = {}, ms = 20000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { redirect: 'follow', ...opts, signal: ctl.signal, headers: { 'user-agent': UA, accept: '*/*', ...(opts.headers || {}) } }); }
  finally { clearTimeout(t); }
}

const linkCache = new Map();
async function checkLink(url) {
  if (linkCache.has(url)) return linkCache.get(url);
  let result = 'ok';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetchT(url, { method: 'GET' });
      // 401/403/429 usually mean "bot blocked", not "gone"; only clear failures are reported.
      result = r.status === 404 || r.status === 410 || r.status >= 500 ? `HTTP ${r.status}` : 'ok';
      r.body?.cancel().catch(() => {});
    } catch (e) {
      result = e.name === 'AbortError' ? 'timed out' : `failed (${e.cause?.code || e.message})`;
    }
    if (result === 'ok') break;
    await new Promise((r) => setTimeout(r, 3000));
  }
  linkCache.set(url, result);
  return result;
}

const repoCache = new Map();
async function repoInfo(repoUrl) {
  const m = /^https:\/\/github\.com\/([^/]+)\/([^/#?]+)/.exec(repoUrl || '');
  if (!m) return null;
  const key = `${m[1]}/${m[2].replace(/\.git$/, '')}`;
  if (repoCache.has(key)) return repoCache.get(key);
  let info = null;
  try {
    const r = await fetchT(`https://api.github.com/repos/${key}`, { headers: { accept: 'application/vnd.github+json', ...(token ? { authorization: `Bearer ${token}` } : {}) } });
    if (r.ok) {
      const d = await r.json();
      info = { stars: d.stargazers_count, pushed: (d.pushed_at || '').slice(0, 10), archived: !!d.archived, spdx: d.license?.spdx_id || null, moved: d.full_name && d.full_name.toLowerCase() !== key.toLowerCase() ? d.full_name : null };
    } else {
      info = { error: `GitHub API ${r.status}` };
    }
  } catch (e) {
    info = { error: `GitHub API failed (${e.message})` };
  }
  repoCache.set(key, info);
  return info;
}

const flags = [];
const flag = (t, a, msg) => flags.push(`- **${a.name}** (listed under ${t.name}): ${msg}`);

for (const t of db.tools) {
  for (const a of t.alternatives) {
    for (const [label, url] of [['site', a.url], ['browser app', a.launch_url], ['repository', a.repo_url]]) {
      if (!url) continue;
      const res = await checkLink(url);
      if (res !== 'ok') flag(t, a, `${label} link ${url} ${res}`);
    }
    // Projects hosted elsewhere can name their official GitHub mirror in mirror_url.
    const info = await repoInfo(a.mirror_url || a.repo_url);
    if (!info) continue;
    if (info.error) { flag(t, a, `${info.error} for ${a.mirror_url || a.repo_url}`); continue; }
    if (Number.isInteger(info.stars)) a.stars = info.stars;
    if (info.pushed && (!a.last_updated || info.pushed > a.last_updated)) a.last_updated = info.pushed;
    if (info.archived) flag(t, a, 'repository is archived');
    if (info.moved) flag(t, a, `repository moved to ${info.moved}`);
    if (info.pushed && new Date(info.pushed) < yearAgo) flag(t, a, `no pushes since ${info.pushed}`);
    const base = (x) => x.replace(/-(only|or-later)$/, '');
    const listed = String(a.license).split(/\s+(?:OR|AND)\s+/).map(base);
    if (!a.mirror_url && info.spdx && info.spdx !== 'NOASSERTION' && !listed.includes(base(info.spdx))) {
      flag(t, a, `GitHub reports license ${info.spdx}, the listing says ${a.license}. Check the project before changing anything.`);
    }
  }
}

const unique = [...new Set(flags)];
const changed = JSON.stringify(db) !== before;
if (changed) await writeFile(file, JSON.stringify(db, null, 2) + '\n');
const report = [
  `Weekly check, ${today.toISOString().slice(0, 10)}.`,
  '',
  changed ? 'Star counts and activity dates were refreshed.' : 'No data changes.',
  '',
  unique.length ? `### Needs a look (${unique.length})\n\n${unique.join('\n')}` : 'All links answered and no project was flagged.',
  '',
].join('\n');
await writeFile(join(root, 'refresh-report.md'), report);
console.log(report);
if (process.env.GITHUB_OUTPUT) {
  await writeFile(process.env.GITHUB_OUTPUT, `changed=${changed}\nflags=${unique.length}\n`, { flag: 'a' });
}
