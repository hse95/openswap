// OpenSwap page behaviour. The render helpers (tile, altPanel, altCard, esc, icon)
// are inlined above this file by scripts/build.mjs.
(() => {
  const data = JSON.parse(document.getElementById('os-data').textContent);
  const tools = data.tools;
  const byId = new Map(tools.map((t) => [t.id, t]));
  const catLabel = Object.fromEntries(data.categories.map((c) => [c.id, c.label]));
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // AI-built tools are shown by default; the chip turns the filter off.
  const DEFAULT_FLAGS = ['ai'];
  const state = { q: '', cat: 'all', flags: new Set(DEFAULT_FLAGS) };
  const phone = window.matchMedia('(max-width: 40rem)');
  const noHover = window.matchMedia('(hover: none)');

  /* ---------- theme ---------- */
  const root = document.documentElement;
  $('#theme').addEventListener('click', () => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    root.dataset.theme = next;
    const tc = document.querySelector('meta[name="theme-color"]');
    if (tc) tc.content = next === 'light' ? '#f3f4f8' : '#0d1220';
    try { localStorage.setItem('openswap-theme', next); } catch (e) { /* private mode */ }
  });

  /* ---------- search ---------- */
  const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const squash = (s) => norm(s).replace(/[^a-z0-9]+/g, '');
  const words = (s) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);
  const slug = (s) => words(s).join('-');
  const linkId = new Map();
  for (const t of tools) {
    linkId.set(t.id, t.id);
    for (const n of [t.name, ...(t.also || [])]) if (!linkId.has(slug(n))) linkId.set(slug(n), t.id);
  }
  // Names people type come first; descriptions only count for longer queries.
  const index = tools.map((t) => {
    const names = [t.name, ...(t.also || []), ...(t.aliases || [])];
    const related = [t.vendor || '', ...t.alternatives.map((a) => a.name)];
    return {
      t,
      names: names.map((n) => ({ w: words(n), sq: squash(n) })),
      related: related.map((n) => ({ w: words(n), sq: squash(n) })),
      text: [t.description, catLabel[t.category]].map((n) => ({ w: words(n), sq: '' })),
      keys: [...new Set(names.flatMap((n) => [squash(n), ...words(n)]).filter((k) => k.length > 2))],
    };
  });

  // Edit distance with an early exit, for typos such as "photoshp".
  function near(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return false;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      let best = i;
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < best) best = cur[j];
      }
      if (best > max) return false;
      prev = cur;
    }
    return prev[b.length] <= max;
  }

  function searchIds(q) {
    const qw = words(q);
    const sq = squash(q);
    if (!sq) return null;
    // A field matches when every typed word starts one of its words, or (names only) it
    // starts with the typed text once spaces are removed: "auto cad" finds AutoCAD.
    const hit = (f, inside) => qw.every((w) => f.w.some((x) => x.startsWith(w))) || (inside && sq.length >= 4 && f.sq.startsWith(sq));
    const direct = index.filter((e) => e.names.some((f) => hit(f, true)) || e.related.some((f) => hit(f, true)) || (sq.length >= 3 && e.text.some((f) => hit(f, false))));
    if (direct.length || sq.length < 4) return { ids: new Set(direct.map((e) => e.t.id)), fuzzy: false };
    const max = sq.length <= 5 ? 1 : 2;
    const fuzzy = index.filter((e) => e.keys.some((k) => near(sq, k, max) || (k.length > sq.length && near(sq, k.slice(0, sq.length), 1))));
    return { ids: new Set(fuzzy.map((e) => e.t.id)), fuzzy: fuzzy.length > 0 };
  }

  /* ---------- filtering ---------- */
  const flagTest = { web: (a) => a.web, mcp: (a) => a.mcp, ai: (a) => a.ai_built };
  const matchAlts = (t) => (state.flags.size ? t.alternatives.filter((a) => [...state.flags].every((f) => flagTest[f](a))) : t.alternatives);

  const statusEl = $('#status');
  const emptyEl = $('#empty');
  const input = $('#q');
  const flagEmptyEl = $('#flag-empty');
  const searchBox = $('.search');

  const flagLabel = { web: 'Runs in browser', mcp: 'AI-agent ready (MCP)', ai: 'AI-built' };
  function apply() {
    const found = searchIds(state.q);
    let shown = 0;
    let withoutFlags = 0;
    for (const li of $$('.tile')) {
      const t = byId.get(li.dataset.id);
      const alts = matchAlts(t);
      const base = (state.cat === 'all' || t.category === state.cat) && (!found || found.ids.has(t.id));
      if (base) withoutFlags++;
      const ok = alts.length > 0 && base;
      li.hidden = !ok;
      if (ok) {
        shown++;
        const key = alts.map((a) => a.name).join('|');
        if (li.dataset.alts !== key) {
          $('.alt', li).innerHTML = altPanel(t, alts);
          li.dataset.alts = key;
        }
      } else {
        li.classList.remove('is-open');
      }
    }
    for (const g of $$('.group')) {
      const vis = $$('.tile:not([hidden])', g);
      const n = vis.length;
      $$('.tile.last', g).forEach((li) => li.classList.remove('last'));
      if (n) vis[n - 1].classList.add('last');
      g.hidden = n === 0;
      $('h2 small', g).textContent = String(n);
    }
    const flagsOnly = !found && state.cat === 'all' && state.flags.size > 0;
    const filtered = found || state.cat !== 'all' || state.flags.size;
    // Nothing shown only because of a flag filter: offer to show everything that matches.
    const hiddenByFlags = shown === 0 && withoutFlags > 0 && state.flags.size > 0;
    emptyEl.hidden = shown > 0 || hiddenByFlags;
    flagEmptyEl.hidden = !hiddenByFlags;
    if (hiddenByFlags) {
      $('#flag-empty-text').textContent = `No ${state.q.trim() ? `alternative for “${state.q.trim()}”` : 'alternative here'} matches the filter: ${[...state.flags].map((f) => flagLabel[f]).join(', ')}.`;
      $('#clear-flags').textContent = `Show all ${withoutFlags} ${withoutFlags === 1 ? 'match' : 'matches'}`;
    }
    if (!shown) {
      $('#empty-q').textContent = state.q.trim() ? `“${state.q.trim()}”` : 'that filter';
    }
    statusEl.textContent = !filtered
      ? `${data.programCount} familiar programs, ${data.altCount} free alternatives. Hover or tap one to see what you can use instead.`
      : flagsOnly && state.flags.size === 1 && state.flags.has('ai')
      ? `Showing the ${shown} tools that have an AI-built alternative. Turn off “AI-built” to see all ${data.programCount} programs.`
      : shown === 0 ? ''
      : `${shown} ${shown === 1 ? 'match' : 'matches'}${found && found.fuzzy ? ` close to “${state.q.trim()}”` : ''}${state.flags.size ? ` (filtered: ${[...state.flags].map((f) => flagLabel[f]).join(', ')})` : ''}`;
    searchBox.classList.toggle('has-q', state.q.length > 0);
  }

  input.addEventListener('input', () => { state.q = input.value; apply(); });
  $('.search .clear').addEventListener('click', () => { input.value = ''; state.q = ''; apply(); input.focus(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && !panel.open) {
      e.preventDefault();
      input.focus();
    } else if (e.key === 'Escape' && !panel.open) {
      closeTiles();
      if (document.activeElement === input && input.value) { input.value = ''; state.q = ''; apply(); }
    }
  });

  for (const chip of $$('.chip[data-cat]')) {
    chip.addEventListener('click', () => {
      state.cat = chip.dataset.cat;
      $$('.chip[data-cat]').forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      apply();
    });
  }
  for (const chip of $$('.chip[data-flag]')) {
    chip.addEventListener('click', () => {
      const f = chip.dataset.flag;
      state.flags.has(f) ? state.flags.delete(f) : state.flags.add(f);
      chip.setAttribute('aria-pressed', String(state.flags.has(f)));
      apply();
    });
  }
  function setFlags(list) {
    state.flags = new Set(list);
    $$('.chip[data-flag]').forEach((c) => c.setAttribute('aria-pressed', String(state.flags.has(c.dataset.flag))));
  }
  $('#clear-flags').addEventListener('click', () => { setFlags([]); apply(); });
  $('#reset').addEventListener('click', () => {
    input.value = ''; state.q = ''; state.cat = 'all'; setFlags([]);
    $$('.chip[data-cat]').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.cat === 'all')));
    apply();
    input.focus();
  });

  /* ---------- tiles ---------- */
  function closeTiles(except) {
    for (const li of $$('.tile.is-open')) {
      if (li !== except) {
        li.classList.remove('is-open');
        $('.face', li).setAttribute('aria-expanded', 'false');
      }
    }
  }
  $('#tools').addEventListener('click', (e) => {
    const more = e.target.closest('[data-more]');
    if (more) { openPanel(more.dataset.more, more); return; }
    const face = e.target.closest('.face');
    if (!face) return;
    const li = face.closest('.tile');
    // On touch screens a second tap closes the tile; with a mouse, clicking pins it open.
    const open = phone.matches || noHover.matches ? !li.classList.contains('is-open') : true;
    closeTiles(li);
    li.classList.toggle('is-open', open);
    face.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.tile') && !e.target.closest('dialog')) closeTiles(); });

  /* ---------- all-alternatives panel + deep links ---------- */
  const panel = $('#panel');
  let opener = null;
  function openPanel(id, from) {
    const t = byId.get(id);
    if (!t) return;
    opener = from || null;
    $('#panel-title').textContent = [t.name, ...(t.also || [])].join(', ');
    $('#panel-kicker').textContent = `${t.alternatives.length === 1 ? 'Free alternative to' : 'Free alternatives to'}`;
    $('#panel-list').innerHTML = t.alternatives.map((a, i) => altCard(a, i === 0 && t.alternatives.length > 1)).join('');
    $('#panel-suggest').href = `${data.site.repo}/issues/new?template=suggest-tool.yml&title=${encodeURIComponent('Suggest: alternative to ' + t.name)}`;
    $('#panel-copy').dataset.id = id;
    $('#panel-copy span').textContent = 'Copy link';
    if (!panel.open) panel.showModal();
    $('.panel-body').scrollTop = 0;
    if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
  }
  panel.addEventListener('close', () => {
    history.replaceState(null, '', location.pathname + location.search);
    if (opener && document.contains(opener)) {
      // The button sits in a layer that is hidden unless its tile is open, so open the tile first.
      const li = opener.closest('.tile');
      if (li) { closeTiles(li); li.classList.add('is-open'); $('.face', li).setAttribute('aria-expanded', 'true'); }
      opener.focus();
    }
  });
  panel.addEventListener('click', (e) => { if (e.target === panel) panel.close(); });
  $('#panel-x').addEventListener('click', () => panel.close());
  $('#panel-copy').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const url = `${location.origin}${location.pathname}#${btn.dataset.id}`;
    try { await navigator.clipboard.writeText(url); $('span', btn).textContent = 'Link copied'; }
    catch (err) { $('span', btn).textContent = url; }
  });
  function fromHash() {
    let raw = location.hash.slice(1);
    try { raw = decodeURIComponent(raw); } catch (e) { return; }
    const id = linkId.get(slug(raw));
    if (!id) return;
    const li = $(`.tile[data-id="${CSS.escape(id)}"]`);
    // A shared link must show its tool even when the default filter would hide it.
    if (li && li.hidden) { setFlags([]); apply(); }
    if (li) li.scrollIntoView({ block: 'center' });
    openPanel(id, li && $('.more', li));
  }
  window.addEventListener('hashchange', fromHash);

  apply();
  fromHash();
})();
