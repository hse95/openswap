// Shared HTML rendering, used by the build script (Node) and by the page (browser).
// Pure functions only: no DOM, no globals.

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function icon(name, cls = '') {
  return `<svg class="i ${cls}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
}

const STATUS_LABEL = { stable: 'Stable', beta: 'Beta', alpha: 'Alpha' };
const OS_LABEL = { windows: 'Windows', macos: 'macOS', linux: 'Linux', web: 'Web', freebsd: 'FreeBSD', android: 'Android', ios: 'iOS' };

export function monogram(name) {
  const words = String(name).replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/);
  const caps = String(name).match(/\p{Lu}/gu) || [];
  let m = words.length > 1 ? words[0][0] + words[1][0] : caps.length > 1 ? caps[0] + caps[1] : String(name).slice(0, 2);
  return m.toUpperCase();
}

export function statusBadge(alt) {
  const s = STATUS_LABEL[alt.status];
  return s ? `<li class="badge st st-${esc(alt.status)}"><span class="dot" aria-hidden="true"></span>${s}</li>` : '';
}

// Short badge row: status first, then what makes the tool easy to try.
export function badges(alt, full = false) {
  const out = [statusBadge(alt)];
  if (alt.web) out.push('<li class="badge" title="Runs in your browser, nothing to install">Web</li>');
  const os = (alt.platforms || []).filter((p) => p !== 'web');
  if (full) {
    if (os.length) out.push(`<li class="badge" title="Desktop app">${os.map((p) => esc(OS_LABEL[p] || p)).join(', ')}</li>`);
  } else if (os.length && !alt.web) {
    out.push('<li class="badge" title="Desktop app">Desktop</li>');
  }
  if (!alt.web && !os.length) out.push('<li class="badge" title="A web app that you, your organization or a provider runs on a server">Self-hosted</li>');
  if (alt.mcp) out.push('<li class="badge" title="AI agents can operate it through MCP">MCP</li>');
  if (alt.ai_built) out.push('<li class="badge" title="Project pages or commit history show that AI coding tools wrote much of it">AI-built</li>');
  return `<ul class="badges">${out.join('')}</ul>`;
}

export function primaryHref(alt) {
  return alt.web && alt.launch_url ? alt.launch_url : alt.url;
}

// The part of a tile that shows the open alternative. `alts` is the list to show
// (already filtered); the first one is the pick.
export function altPanel(tool, alts) {
  const a = alts[0];
  if (!a) return '';
  const rest = alts.length - 1;
  const total = tool.alternatives.length;
  // When a filter hides some alternatives, the button says how many there are in all.
  const moreLabel = alts.length < total ? `All ${total} options` : rest > 0 ? `+${rest} more` : 'Details';
  // Name one of the others in the hint, preferring a newer AI-built or agent-ready one.
  const others = alts.slice(1);
  const named = others.find((x) => x.ai_built) || others.find((x) => x.mcp) || others[0];
  const moreHint = rest > 0 && alts.length === total ? `<span class="more-hint">incl. ${esc(named.name)}</span>` : '';
  return `
    <p class="alt-kicker">Free alternative to ${esc(tool.name)}${(tool.also || []).length ? ' and similar' : ''}</p>
    <a class="alt-link" href="${esc(primaryHref(a))}" target="_blank" rel="noopener">
      <span class="alt-name${a.name.length > 15 ? ' long' : ''}">${esc(a.name)}</span>${icon('ext')}
      <span class="sr"> (opens ${a.web && a.launch_url ? 'the app' : 'the project site'} in a new tab)</span>
    </a>
    <p class="alt-desc">${esc(a.description)}</p>
    ${badges(a)}
    <button class="more" type="button" data-more="${esc(tool.id)}" aria-haspopup="dialog">${moreLabel}${moreHint}</button>`;
}

export function tile(tool, alts, catLabel) {
  const n = tool.alternatives.length;
  const names = [tool.name, ...(tool.also || [])];
  return `
  <li class="tile" data-id="${esc(tool.id)}" data-cat="${esc(tool.category)}">
    <button class="face" type="button" aria-expanded="false" aria-controls="alt-${esc(tool.id)}">
      <span class="face-top">${icon('c-' + tool.category)}<span class="face-count">${n} free ${n === 1 ? 'option' : 'options'}</span></span>
      <span class="face-main">
        <span class="face-name${names.length > 1 || tool.name.length > 18 ? ' long' : ''}">${names.map((x) => `<span class="n">${esc(x)}</span>`).join('<span class="sep-n">, </span>')}</span>
        <span class="face-desc">${esc(tool.description)}</span>
      </span>
      ${icon('chev', 'face-chev')}
      <span class="sr">, ${esc(catLabel)}. Show the free alternative.</span>
    </button>
    <div class="alt-wrap"><div class="alt" id="alt-${esc(tool.id)}">${altPanel(tool, alts)}</div></div>
  </li>`;
}

function fmtStars(n) {
  if (n == null) return '';
  return n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k' : String(n);
}

function fmtDate(iso) {
  if (!iso) return '';
  const [y, m] = iso.split('-').map(Number);
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1];
  return mon ? `${mon} ${y}` : String(y);
}

// One alternative inside the "all alternatives" panel.
export function altCard(alt, isPick) {
  const meta = [
    alt.license ? `<span title="License">${esc(alt.license)}</span>` : '',
    alt.stars != null && alt.stars >= 50 ? `<span title="GitHub stars">${icon('star')}${fmtStars(alt.stars)}</span>` : '',
    alt.last_updated ? `<span title="Last release or commit seen">Updated ${fmtDate(alt.last_updated)}</span>` : '',
  ].filter(Boolean).join('');
  const shot = alt.image
    ? `<figure class="shot"><img src="${esc(alt.image.src)}" alt="${esc(alt.image.alt || alt.name + ' screenshot')}" loading="lazy" width="${alt.image.width || 1200}" height="${alt.image.height || 750}"><figcaption>${esc(alt.image.credit)}</figcaption></figure>`
    : '';
  const launch = alt.web && alt.launch_url
    ? `<a class="btn btn-solid" href="${esc(alt.launch_url)}" target="_blank" rel="noopener">Open in browser${icon('ext')}</a><a class="btn" href="${esc(alt.url)}" target="_blank" rel="noopener">Project site${icon('ext')}</a>`
    : `<a class="btn btn-solid" href="${esc(alt.url)}" target="_blank" rel="noopener">Open site${icon('ext')}</a>`;
  const src = alt.repo_url && alt.repo_url !== alt.url
    ? `<a class="btn" href="${esc(alt.repo_url)}" target="_blank" rel="noopener">Source code${icon('ext')}</a>`
    : '';
  return `
  <li class="card">
    <div class="card-head">
      <span class="mono" aria-hidden="true">${esc(monogram(alt.name))}</span>
      <div>
        <h3>${esc(alt.name)}${isPick ? '<span class="pick">Most established</span>' : ''}</h3>
        <p class="card-desc">${esc(alt.description)}</p>
      </div>
    </div>
    ${shot}
    ${badges(alt, true)}
    ${meta ? `<p class="card-meta">${meta}</p>` : ''}
    ${alt.notes ? `<p class="card-note">${icon('note')}<span>${esc(alt.notes)}</span></p>` : ''}
    <div class="card-actions">${launch}${src}</div>
  </li>`;
}
