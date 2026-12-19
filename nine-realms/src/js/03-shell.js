
  /* ------------------------------------------------------------------ *
   * STYLES
   * ------------------------------------------------------------------ */
  const styles = (() => {
    let theme, comp;
    function inject() {
      const host = doc.head || root;
      if (comp) return;
      if (THEME_CSS) { theme = h('style', { id: 'tn-theme-css' }); theme.textContent = THEME_CSS; host.append(theme); }
      comp = h('style', { id: 'tn-component-css' }); comp.textContent = COMPONENT_CSS; host.append(comp);
    }
    /** If the Stylus edition is active it sets --tn-stylus:1; drop the bundled duplicate. */
    function dedupe() {
      if (theme && getComputedStyle(root).getPropertyValue('--tn-stylus').trim() === '1') { theme.remove(); theme = null; }
    }
    /** Keep our sheets last in <head> so they win ties against late YouTube sheets. */
    function keepLast() { const hd = doc.head; if (!hd || !comp) return; if (hd.lastElementChild !== comp) { if (theme) hd.append(theme); hd.append(comp); } }
    function remove() { theme && theme.remove(); comp && comp.remove(); theme = comp = null; }
    return { inject, dedupe, keepLast, remove };
  })();

  /* ------------------------------------------------------------------ *
   * ROUTER & REALMS
   * ------------------------------------------------------------------ */
  function pageFromUrl(href) {
    let u; try { u = new URL(href || location.href, location.origin); } catch { return 'other'; }
    const p = u.pathname;
    if (p === '/' || p === '') return 'home';
    if (p.startsWith('/watch')) return 'watch';
    if (p.startsWith('/results')) return 'search';
    if (p.startsWith('/shorts')) return 'shorts';
    if (p.startsWith('/feed/subscriptions')) return 'subs';
    if (p.startsWith('/feed/history')) return 'history';
    if (p.startsWith('/playlist') && u.searchParams.get('list') === 'WL') return 'wl';
    if (p.startsWith('/playlist') || p.startsWith('/feed/playlists') || p.startsWith('/feed/library') || p.startsWith('/feed/you')) return 'archives';
    if (p.startsWith('/account')) return 'settings';
    if (p.startsWith('/feed/')) return 'feed';
    if (/^\/(@|channel\/|c\/|user\/)/.test(p)) return 'channel';
    return 'other';
  }
  /** Realm identities — the conventional label is always shown alongside. */
  const REALMS = {
    home:     { realm: 'Asgard', title: 'The Golden Realm', label: 'Home', icon: 'asgard' },
    subs:     { realm: 'Midgard', title: 'Realm of Mortals', label: 'Subscriptions', icon: 'midgard' },
    wl:       { realm: 'Valhalla', title: 'Hall of Awaiting Legends', label: 'Watch Later', icon: 'valhalla' },
    history:  { realm: "Mimir's Well", title: 'Memory drawn up from the roots', label: 'History', icon: 'well' },
    archives: { realm: 'The Royal Archives', title: 'Collections of the House of Odin', label: 'Playlists & Library', icon: 'archives' },
    search:   { realm: "Heimdall's Sight", title: 'Nothing in the Nine Realms is hidden', label: 'Search', icon: 'sight' },
    shorts:   { realm: 'The Crossroads', title: 'Where brief paths meet', label: 'Shorts', icon: 'crossroads' },
    watch:    { realm: 'Hlidskjalf', title: 'The High Seat, from which all is seen', label: 'Watch', icon: 'void' },
    channel:  { realm: 'A Hall of Midgard', title: 'Its keeper and their works', label: 'Channel', icon: 'midgard' },
    settings: { realm: "The All-Father's Council", title: 'Where the realm is ordered', label: 'Settings', icon: 'council' },
    feed:     { realm: 'The Realms Beyond', title: 'Further roads of the World Tree', label: 'Explore', icon: 'tree' },
    other:    { realm: 'The Nine Realms', title: 'Heimdall’s archive of Midgard', label: 'YouTube', icon: 'tree' },
  };
  const router = (() => {
    let page = 'other';
    function update() {
      const next = pageFromUrl();
      root.dataset.tnPage = next;
      if (next !== page) { const prev = page; page = next; emit('page', { page, prev }); }
      emit('route', { page });
    }
    return { update, get page() { return page; } };
  })();

  /* ------------------------------------------------------------------ *
   * BIFROST — a brief refracted sweep when you travel between realms.
   * Never blocks input (pointer-events:none); only when the section changes.
   * ------------------------------------------------------------------ */
  const bifrost = (() => {
    let el, card, flyer, t1, t2, travelling = false, viaMap = false;
    function ensure() {
      if (el && el.isConnected) return;
      card = h('div', { class: 'tn-bifrost__card', 'aria-hidden': 'true' });
      flyer = h('div', { class: 'tn-bifrost__flyer', 'data-tn-fallback': '' });
      el = h('div', { id: 'tn-bifrost', 'aria-hidden': 'true' }, h('div', { class: 'tn-bifrost__beam' }), h('div', { class: 'tn-bifrost__prism' }), flyer, card);
      doc.body.append(el);
    }
    function start(url) {
      const E = eff();
      if (!E.bifrost || motionLevel() !== 'full' || !doc.body) return;
      const dest = pageFromUrl(url);
      if (dest === router.page && !viaMap) return;
      ensure();
      const r = REALMS[dest] || REALMS.other;
      card.textContent = '';
      if (E.realmNames) append(card, [h('span', { class: 'tn-bifrost__realm', text: r.realm }), h('span', { class: 'tn-bifrost__label', text: r.label })]);
      flyer.textContent = '';
      if (E.art && (viaMap || E.stormLevel === 'cinematic') && assets.has('mcu-fly')) flyer.append(assets.img('mcu-fly', 'tn-bifrost__thor'));
      clearTimeout(t1); clearTimeout(t2);
      el.classList.remove('is-on', 'is-out'); void el.offsetWidth; el.classList.add('is-on');
      travelling = true; viaMap = false;
      t1 = setTimeout(arrive, 2600); // never linger if YouTube is slow
    }
    function arrive() {
      if (!el || !travelling) return;
      travelling = false; clearTimeout(t1);
      el.classList.add('is-out');
      t2 = setTimeout(() => el && el.classList.remove('is-on', 'is-out'), 700);
    }
    const viaYggdrasil = () => { viaMap = true; };
    return { start, arrive, viaYggdrasil };
  })();

  /* ------------------------------------------------------------------ *
   * LOADING SEQUENCE — darkness, silver lines draw the emblem, gold
   * inscriptions ring it, a pulse, and the Bifrost opens. Shown once per
   * browser session, click-through, skippable, ends when the page is ready.
   * ------------------------------------------------------------------ */
  const boot = (() => {
    let el, born = 0, ended = false;
    const INSCRIPTION = 'HEIMDALL · WARDEN OF THE BIFROST · KEEPER OF MIDGARD’S RECORDS · THE NINE REALMS · ';
    function variant() {
      const v = cfg.bootVariant;
      if (v !== 'auto') return v;
      const d = new Date();
      if (cfg.env === 'jim') return 'comic';
      if (d.getHours() >= 23 || d.getHours() < 5) return 'odinsleep';
      return ['emblem', 'emblem', 'emblem', 'stormbreaker', 'yggdrasil'][d.getDate() % 5];
    }
    function emblemScene() {
      const ring = nextId('ring');
      const parts = EMBLEM.d.split(/(?=M)/).filter((p) => p.trim().length > 4);
      return s('svg', { viewBox: '-14 -14 128 128', class: 'tn-boot__svg' },
        s('defs', null, s('path', { id: ring, d: 'M50 -6 A56 56 0 1 1 49.9 -6' })),
        s('g', { class: 'tn-boot__lines' }, parts.map((d) => s('path', { d, pathLength: '1' }))),
        s('path', { class: 'tn-boot__fill', d: EMBLEM.d, 'fill-rule': 'evenodd' }),
        s('text', { class: 'tn-boot__inscr' }, s('textPath', { href: '#' + ring, startOffset: '0', text: INSCRIPTION + INSCRIPTION.slice(0, 40) })),
        s('circle', { class: 'tn-boot__pulse', cx: '50', cy: '50', r: '48' }),
        s('path', { class: 'tn-boot__arc', d: boltPath(8, 18, 40, 60, .3, 4) }),
        s('path', { class: 'tn-boot__arc tn-boot__arc--2', d: boltPath(92, 30, 62, 74, .3, 4) }));
    }
    function scene(v) {
      if (v === 'stormbreaker' && assets.has('stormbreaker')) return h('div', { class: 'tn-boot__axe', 'data-tn-fallback': '' }, assets.img('stormbreaker', ''));
      if (v === 'yggdrasil') return yggdrasilGlyph('tn-boot__tree');
      if (v === 'odinsleep') return h('div', { class: 'tn-boot__eye' }, GLYPH.eye(false));
      if (v === 'comic') return h('div', { class: 'tn-boot__comic' }, h('div', { class: 'tn-boot__comic-kicker', text: 'Heimdall presents' }), h('div', { class: 'tn-boot__comic-title', text: 'The Nine Realms' }), h('div', { class: 'tn-boot__comic-sub', text: 'No. 1 · Midgard edition' }));
      return emblemScene();
    }
    function run() {
      const E = eff();
      if (!E.boot || motionLevel() !== 'full' || session.get('booted')) return;
      session.set('booted', '1');
      const v = variant();
      el = h('div', { id: 'tn-boot', class: 'tn-boot--' + v, 'aria-hidden': 'true' },
        h('div', { class: 'tn-boot__stage' }, scene(v)),
        h('div', { class: 'tn-boot__iris' }));
      root.append(el); // <body> may not exist yet at document-start
      born = performance.now();
      const skip = () => end(true);
      for (const t of ['keydown', 'pointerdown', 'wheel']) window.addEventListener(t, skip, { once: true, capture: true, passive: true });
      setTimeout(() => end(), 2600); // hard ceiling
    }
    /** Called when the page is really ready. The animation is allowed to finish its line drawing (≤1.1s) only if it is still early. */
    function ready() {
      if (!el || ended) return;
      const age = performance.now() - born;
      setTimeout(() => end(), Math.max(0, 1100 - age));
    }
    function end(fast) {
      if (!el || ended) return;
      ended = true;
      el.classList.add(fast ? 'is-skip' : 'is-open');
      setTimeout(() => { el && el.remove(); el = null; }, fast ? 200 : 900);
    }
    return { run, ready };
  })();

  /** A small World Tree glyph (original drawing), used by the boot variant and the map. */
  function yggdrasilGlyph(cls = '') {
    const g = s('g', { class: 'tn-ygg-lines' });
    const P = ['M50 96 C50 80 49 66 50 50', 'M50 50 C48 38 40 28 26 22', 'M50 50 C52 38 60 28 74 22', 'M50 40 C50 28 50 18 50 6', 'M26 22 C20 18 14 16 8 16', 'M74 22 C80 18 86 16 92 16',
      'M50 84 C42 88 30 90 18 96', 'M50 84 C58 88 70 90 82 96', 'M50 62 C40 60 30 60 20 62', 'M50 62 C60 60 70 60 80 62'];
    for (const d of P) g.append(s('path', { d, pathLength: '1' }));
    const nodes = [[50, 6], [26, 22], [74, 22], [8, 16], [92, 16], [50, 50], [20, 62], [80, 62], [50, 96]];
    return s('svg', { viewBox: '0 0 100 102', class: cls, 'aria-hidden': 'true' }, g, nodes.map(([x, y]) => s('circle', { class: 'tn-ygg-node', cx: x, cy: y, r: '2.6' })));
  }
