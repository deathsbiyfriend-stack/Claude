
  /* ------------------------------------------------------------------ *
   * CHARACTER RIG — the supplied art, layered for animation:
   * base · cape layer (sways from the shoulders) · Uru/steel glint
   * (CSS mask from the metal map) · rim light · weapon charge arcs.
   * ------------------------------------------------------------------ */
  const RIGS = {
    'mcu-carry': { cape: 'mcu-carry-capelayer', metal: 'mcu-carry-metal', arc: [.17, .62], label: 'Thor carrying Stormbreaker' },
    'mcu-raise': { cape: 'mcu-raise-capelayer', metal: 'mcu-raise-metal', arc: [.14, .2], label: 'Thor raising Stormbreaker' },
    'mcu-fly':   { cape: 'mcu-fly-capelayer', metal: 'mcu-fly-metal', arc: [.2, .5], label: 'Thor in flight with Stormbreaker' },
    'comic-thor': { cape: null, metal: null, arc: [.62, .08], label: 'Thor, comic illustration by GuiPalomino' },
  };
  function rig(name, { arcs = true } = {}) {
    const R = RIGS[name] || {};
    const el = h('div', { class: `tn-rig tn-rig--${name}`, 'data-tn-fallback': '', role: 'img', 'aria-label': R.label || '' },
      assets.img(name, 'tn-rig__base'),
      R.cape && assets.has(R.cape) ? assets.img(R.cape, 'tn-rig__cape') : null,
      R.metal && assets.has(R.metal) ? h('div', { class: 'tn-rig__glint', style: { '-webkit-mask-image': assets.css(R.metal), maskImage: assets.css(R.metal) } }) : null,
      h('div', { class: 'tn-rig__rim', style: { '-webkit-mask-image': assets.css(name), maskImage: assets.css(name) } }));
    if (arcs && R.arc) {
      const [x, y] = R.arc;
      const svg = s('svg', { class: 'tn-rig__arcs', viewBox: '-50 -50 100 100', style: `left:${x * 100}%;top:${y * 100}%` });
      for (let i = 0; i < 3; i++) svg.append(s('path', { class: 'tn-arc tn-arc--' + i, d: boltPath(0, 0, rand(-46, 46), rand(-46, 46), .35, 4) }));
      el.append(svg);
    }
    return el;
  }
  function heroArtName() {
    const E = eff();
    if (E.heroArt !== 'auto') return E.heroArt;
    return (ENVS[E.env] && ENVS[E.env].art) || null;
  }

  /* ------------------------------------------------------------------ *
   * ASGARD — the homepage composition
   * ------------------------------------------------------------------ */
  const WEEKDAYS = [ // the Norse and Roman gods still hiding in Midgard's week
    ['Sunday', 'the Sun’s day — Sól drives her chariot'], ['Monday', 'the Moon’s day — Máni’s turn across the sky'],
    ['Tuesday', 'Týr’s day — the one-handed god of law'], ['Wednesday', 'Odin’s day — Woden, the All-Father'],
    ['Thursday', 'Thor’s day. Naturally.'], ['Friday', 'Frigg’s day — the Queen of Asgard'], ['Saturday', 'Saturn’s day — the one Roman who stayed'],
  ];
  const hero = (() => {
    let el, built = '', io;
    function greeting() {
      const hr = new Date().getHours();
      if (hr < 5) return ['The realm sleeps.', 'Heimdall does not. Neither, it seems, do you.'];
      if (hr < 12) return ['Good morning, traveller.', 'The Bifrost is open and the archive of Midgard awaits.'];
      if (hr < 18) return ['Good afternoon, traveller.', 'The archive has grown since you last looked. It always has.'];
      return ['Good evening, traveller.', 'The storm gathers over Asgard. A fine hour for moving pictures.'];
    }
    function lastVideo() { const r = data.recent(); return r.find((x) => x.id) || null; }
    function build() {
      const E = eff();
      const [title, lede] = greeting();
      const wd = WEEKDAYS[new Date().getDay()];
      const art = E.art && E.hero ? heroArtName() : null;
      const last = lastVideo();
      const act = (label, icon, run, gold) => h('button', { type: 'button', class: 'tn-btn' + (gold ? ' tn-btn--gold' : ''), onclick: run }, ICONS[icon](), label);
      el = h('section', { id: 'tn-hero', class: 'tn-hero' + (art ? ' has-art tn-hero--' + art : ''), 'aria-label': 'Asgard, the Golden Realm' },
        h('div', { class: 'tn-hero__ornament', 'aria-hidden': 'true' }, emblem({ cls: 'tn-hero__watermark' })),
        h('div', { class: 'tn-hero__text' },
          h('div', { class: 'tn-hero__eyebrow' }, h('span', { class: 'tn-inscr', text: 'Asgard · The Golden Realm' }), h('span', { class: 'tn-hero__conv', text: 'Home' })),
          h('h1', { class: 'tn-hero__title', text: title }),
          h('p', { class: 'tn-hero__lede', text: lede }),
          h('div', { class: 'tn-hero__actions' },
            act("Heimdall's Sight", 'sight', () => sight.open(), true),
            last ? act('Return to “' + (last.title || 'your last video').slice(0, 38) + (last.title && last.title.length > 38 ? '…”' : '”'), 'play', () => go(`/watch?v=${encodeURIComponent(last.id)}${last.t > 30 ? `&t=${Math.floor(last.t)}s` : ''}`)) : null,
            act('The Book of the Odinson', 'book', () => book.open()),
            act('Yggdrasil', 'tree', () => yggdrasil.open())),
          h('div', { class: 'tn-hero__day' }, h('b', { text: wd[0] }), ' — ', wd[1])),
        art ? h('div', { class: 'tn-hero__art' }, rig(art), h('div', { class: 'tn-hero__krackle', 'aria-hidden': 'true' }, krackle(16))) : null,
        art === 'comic-thor' ? h('div', { class: 'tn-hero__credit', text: 'Illustration: GuiPalomino, 2015' }) : null);
      built = art + '|' + E.env;
      // pause the hero's loops while it is scrolled away
      io && io.disconnect();
      io = new IntersectionObserver(([e]) => el && el.classList.toggle('is-offscreen', !e.isIntersecting));
      io.observe(el);
      return el;
    }
    function destroy() { io && io.disconnect(); io = null; el && el.remove(); el = null; built = ''; }
    function sync() {
      const E = eff();
      const host = router.page === 'home' && E.hero !== false && $('ytd-browse[page-subtype="home"]:not([hidden]) ytd-rich-grid-renderer');
      if (!host) { if (el) destroy(); return; }
      const want = (E.art && E.hero ? heroArtName() : null) + '|' + E.env;
      if (el && built !== want) destroy();
      if (!el) build();
      if (el.parentElement !== host.parentElement || el.nextElementSibling !== host) host.parentElement.insertBefore(el, host);
    }
    on('recent', () => { if (el) { destroy(); sync(); } });
    return { sync, destroy };
  })();

  /* ------------------------------------------------------------------ *
   * REALM PLAQUES — each section announces its realm (and its plain name)
   * ------------------------------------------------------------------ */
  const plaque = (() => {
    let el, key = '';
    const HOSTS = {
      subs: 'ytd-browse[page-subtype="subscriptions"]:not([hidden]) #primary',
      history: 'ytd-browse[page-subtype="history"]:not([hidden]) #primary',
      archives: 'ytd-browse[page-subtype="playlists"]:not([hidden]) #primary, ytd-browse[page-subtype="library"]:not([hidden]) #primary, ytd-browse[page-subtype="you"]:not([hidden]) #primary',
      search: 'ytd-search:not([hidden]) #primary',
      feed: 'ytd-browse:not([hidden]):not([page-subtype="home"]):not([page-subtype="channels"]) ytd-two-column-browse-results-renderer > #primary',
    };
    function sync() {
      const E = eff(); const pg = router.page;
      const sel = E.realmNames && HOSTS[pg];
      const host = sel && $(sel);
      if (!host) { el && el.remove(); el = null; key = ''; return; }
      const q = pg === 'search' ? new URLSearchParams(location.search).get('search_query') || '' : '';
      const k = pg + '|' + q;
      if (!el || key !== k) {
        el && el.remove();
        const r = REALMS[pg];
        el = h('div', { id: 'tn-plaque', class: 'tn-plaque' },
          h('span', { class: 'tn-plaque__icon' }, ICONS[r.icon]()),
          h('div', null,
            h('div', { class: 'tn-plaque__realm' }, h('span', { class: 'tn-inscr', text: r.realm }), h('span', { class: 'tn-plaque__conv', text: r.label })),
            h('div', { class: 'tn-plaque__title', text: q ? `“${q}” — ${r.title}.` : r.title + '.' })));
        key = k;
      }
      if (host.firstElementChild !== el) host.prepend(el);
    }
    return { sync };
  })();

  /* ------------------------------------------------------------------ *
   * SORROW — the Mjolnir-less Thor keeps vigil over empty and broken things
   * ------------------------------------------------------------------ */
  const SORROW_LINES = {
    empty: ['Nothing here yet. Even Valhalla had a first warrior.', 'An empty hall. It echoes beautifully, at least.', 'The shelves are bare. I have checked twice.'],
    search: ['Heimdall saw nothing. That has happened only rarely.', 'No such record in all the Nine Realms. Try other words?', 'Not found. I would blame Loki, but he is busy.'],
    error: ['Fear not. The recording has merely vanished. I shall blame Loki.', 'This record cannot be summoned. The Norns have their reasons.'],
  };
  function sorrowCard(kind = 'empty', small = false) {
    return h('div', { class: 'tn-sorrow' + (small ? ' tn-sorrow--small' : ''), 'data-tn-fallback': '' },
      h('div', { class: 'tn-sorrow__art' }, assets.img('chibi-sad-body', 'tn-sorrow__body'), assets.img('chibi-sad-dream', 'tn-sorrow__dream')),
      h('p', { class: 'tn-sorrow__line', text: pick(SORROW_LINES[kind] || SORROW_LINES.empty) }));
  }
  const sorrow = (() => {
    const SEL = 'ytd-browse:not([hidden]) ytd-message-renderer, ytd-browse:not([hidden]) yt-empty-state-view-model, ytd-search ytd-background-promo-renderer, ytd-browse:not([hidden]) ytd-background-promo-renderer';
    let lastErr = '';
    function sync() {
      const E = eff();
      if (!E.art) { $$('.tn-sorrow').forEach((x) => x.remove()); return; }
      for (const box of $$(SEL)) {
        if (box.querySelector(':scope > .tn-sorrow') || !box.offsetParent) continue;
        box.prepend(sorrowCard(box.closest('ytd-search') ? 'search' : 'empty'));
        companion.mood('sad', 9000);
      }
      // unavailable / errored video
      if (router.page === 'watch') {
        const err = $('#movie_player .ytp-error:not([style*="display: none"]), yt-playability-error-supported-renderers:not([hidden])');
        const id = new URLSearchParams(location.search).get('v') || '';
        if (err && err.offsetParent && lastErr !== id) {
          lastErr = id;
          companion.mood('sad', 12000);
          raven.show({ kicker: 'A record is lost', title: 'This video is unavailable', body: pick(SORROW_LINES.error), art: 'chibi-sad', ms: 7000 });
        }
      }
    }
    return { sync };
  })();
