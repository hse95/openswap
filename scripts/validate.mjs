#!/usr/bin/env node
// Checks data/tools.json against the rules in the README. Run directly or through the build.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const OSI = new Set([
  'MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'Zlib', 'BSL-1.0', 'Unlicense', '0BSD',
  'MPL-2.0', 'EPL-1.0', 'EPL-2.0', 'CDDL-1.0', 'CECILL-2.1', 'EUPL-1.2', 'OSL-3.0', 'Artistic-2.0',
  'LGPL-2.0-only', 'LGPL-2.1-only', 'LGPL-2.1-or-later', 'LGPL-3.0-only', 'LGPL-3.0-or-later', 'LGPL-2.0-or-later',
  'GPL-2.0-only', 'GPL-2.0-or-later', 'GPL-3.0-only', 'GPL-3.0-or-later',
  'AGPL-3.0-only', 'AGPL-3.0-or-later',
  // Used where a project's pages name the version but not "only" or "or later".
  'GPL-2.0', 'GPL-3.0', 'LGPL-2.1', 'LGPL-3.0', 'AGPL-3.0', 'CPAL-1.0',
]);
const STATUS = new Set(['stable', 'beta', 'alpha']);
const OS = new Set(['windows', 'macos', 'linux', 'web', 'freebsd', 'android', 'ios']);
const BANNED = /\b(clones?|same as|replaces|replacement|better than|drop-in|identical|equivalent|compatible with)\b/i;
const isUrl = (u) => typeof u === 'string' && /^https:\/\/[^\s]+$/.test(u);

export function validate(db, site) {
  const errs = [];
  const cats = new Set(site.categories.map((c) => c.id));
  const ids = new Set();
  for (const t of db.tools || []) {
    const at = `tool "${t.id}"`;
    if (!/^[a-z0-9][a-z0-9-]*$/.test(t.id || '')) errs.push(`${at}: id must be a lowercase slug`);
    if (ids.has(t.id)) errs.push(`${at}: duplicate id`);
    ids.add(t.id);
    if (!t.name) errs.push(`${at}: missing name`);
    if (!cats.has(t.category)) errs.push(`${at}: unknown category "${t.category}"`);
    if (!t.description || t.description.length > 60) errs.push(`${at}: description missing or over 60 characters`);
    if (!Array.isArray(t.aliases)) errs.push(`${at}: aliases must be a list`);
    if (t.also && !(Array.isArray(t.also) && t.also.every((x) => typeof x === 'string' && x))) errs.push(`${at}: also must be a list of names`);
    if (BANNED.test(t.description || '')) errs.push(`${at}: wording rule`);
    if (!Array.isArray(t.alternatives) || !t.alternatives.length) { errs.push(`${at}: needs at least one alternative`); continue; }
    for (const a of t.alternatives) {
      const aa = `${at} -> "${a.name}"`;
      if (!a.name) errs.push(`${aa}: missing name`);
      if (!isUrl(a.url)) errs.push(`${aa}: url must be https`);
      if (!isUrl(a.repo_url)) errs.push(`${aa}: repo_url must be https`);
      if (!a.description || a.description.length > 130) errs.push(`${aa}: description missing or over 130 characters`);
      if (BANNED.test(a.description || '') || BANNED.test(a.notes || '')) errs.push(`${aa}: wording rule (no "clone", "same as", "replaces", "better than", "identical", "compatible with")`);
      const parts = String(a.license || '').split(/\s+(?:OR|AND)\s+/);
      if (!a.license || !parts.every((p) => OSI.has(p))) errs.push(`${aa}: license "${a.license}" is not on the OSI list in scripts/validate.mjs`);
      if (!isUrl(a.license_source)) errs.push(`${aa}: license_source must be an https link`);
      if (!STATUS.has(a.status)) errs.push(`${aa}: status must be stable, beta or alpha`);
      if (!Array.isArray(a.platforms) || !a.platforms.length || !a.platforms.every((p) => OS.has(p))) errs.push(`${aa}: platforms invalid`);
      if (a.web && !isUrl(a.launch_url)) errs.push(`${aa}: web tools need launch_url`);
      if (a.web && !a.platforms.includes('web')) errs.push(`${aa}: web is true but platforms does not include "web"`);
      if (a.mirror_url && !/^https:\/\/github\.com\/[^/]+\/[^/]+$/.test(a.mirror_url)) errs.push(`${aa}: mirror_url must be a GitHub repository`);
      if (a.mcp && !isUrl(a.mcp_source)) errs.push(`${aa}: mcp needs mcp_source`);
      if (a.ai_built && !isUrl(a.ai_built_source)) errs.push(`${aa}: ai_built needs ai_built_source`);
      if (a.stars != null && !Number.isInteger(a.stars)) errs.push(`${aa}: stars must be a whole number or null`);
      if (a.last_updated && !/^\d{4}-\d{2}-\d{2}$/.test(a.last_updated)) errs.push(`${aa}: last_updated must be YYYY-MM-DD`);
      if (a.image && !(a.image.src && a.image.credit && a.image.license && isUrl(a.image.source_url))) errs.push(`${aa}: image needs src, credit, license and source_url`);
    }
  }
  return errs;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const db = JSON.parse(await readFile(join(root, 'data/tools.json'), 'utf8'));
  const site = JSON.parse(await readFile(join(root, 'data/site.json'), 'utf8'));
  const errs = validate(db, site);
  if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
  console.log(`data/tools.json is valid: ${db.tools.length} tools.`);
}
