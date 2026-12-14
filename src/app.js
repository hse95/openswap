// OpenSwap page behaviour. The render helpers (tile, altPanel, altCard, esc, icon)
// are inlined above this file by scripts/build.mjs.
(() => {
  const data = JSON.parse(document.getElementById('os-data').textContent);
  const tools = data.tools;
  const byId = new Map(tools.map((t) => [t.id, t]));
  const catLabel = Object.fromEntries(data.categories.map((c) => [c.id, c.label]));
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const state = { q: '', cat: 'all', flags: new Set() };
  const phone = window.matchMedia('(max-width: 40rem)');

  /* ---------- theme ---------- */
  const root = document.documentElement;
  $('#theme').addEventListener('click', () => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    root.dataset.theme = next;
    try { localStorage.setItem('openswap-theme', next); } catch (e) { /* private mode */ }
  });

  /* ---------- search ---------- */
  const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const squash = (s) => norm(s).replace(/[^a-z0-9]+/g, '');
  const index = tools.map((t) => {
    const names = [t.name, ...(t.aliases || [])];
    const all = [...names, t.vendor || '', t.description, catLabel[t.category], ...t.alternatives.map((a) => a.name)];
    return {
      t,
      hay: all.map(norm).join(' | '),
      haySq: all.map(squash).join('|'),
      keys: [...new Set(names.flatMap((n) => [squash(n), ...norm(n).split(/[^a-z0-9]+/)]).filter((k) => k.length > 2))],
    };
  });

  // Edit distance with an early exit, for typos such as "abacus" -> "abaqus".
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
    const n = norm(q).trim();
    const sq = squash(q);
    if (!sq) return null;
    const words = n.split(/\s+/).filter(Boolean);
    const direct = index.filter((e) => e.haySq.includes(sq) || words.every((w) => e.hay.includes(w)));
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
  const searchBox = $('.search');

  function apply() {
    const found = searchIds(state.q);
    let shown = 0;
    for (const li of $$('.tile')) {
      const t = byId.get(li.dataset.id);
      const alts = matchAlts(t);
      const ok = alts.length > 0 && (state.cat === 'all' || t.category === state.cat) && (!found || found.ids.has(t.id));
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
      $('h2 small', g).textContent = n === 1 ? '1 tool' : `${n} tools`;
    }
    const filtered = found || state.cat !== 'all' || state.flags.size;
    emptyEl.hidden = shown > 0;
    if (!shown) {
      $('#empty-q').textContent = state.q.trim() ? `“${state.q.trim()}”` : 'that filter';
    }
    statusEl.textContent = !filtered
      ? `${tools.length} familiar tools, ${data.altCount} free alternatives. Hover or tap a tool to see what you can use instead.`
      : shown === 0 ? ''
      : `${shown} ${shown === 1 ? 'tool' : 'tools'}${found && found.fuzzy ? ` close to “${state.q.trim()}”` : ''}`;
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
  $('#reset').addEventListener('click', () => {
    input.value = ''; state.q = ''; state.cat = 'all'; state.flags.clear();
    $$('.chip[data-cat]').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.cat === 'all')));
    $$('.chip[data-flag]').forEach((c) => c.setAttribute('aria-pressed', 'false'));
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
    const open = phone.matches ? !li.classList.contains('is-open') : true;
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
    $('#panel-title').textContent = t.name;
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
    if (opener && document.contains(opener)) opener.focus();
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
    const id = decodeURIComponent(location.hash.slice(1));
    if (byId.has(id)) {
      const li = $(`.tile[data-id="${CSS.escape(id)}"]`);
      if (li) li.scrollIntoView({ block: 'center' });
      openPanel(id, li && $('.face', li));
    }
  }
  window.addEventListener('hashchange', fromHash);

  apply();
  fromHash();
})();
