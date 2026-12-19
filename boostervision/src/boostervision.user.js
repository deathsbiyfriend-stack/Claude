// ==UserScript==
// @name         BOOSTERVISION — Booster Gold Network for YouTube
// @namespace    boostervision.network
// @version      1.0.1
// @updateURL    https://raw.githubusercontent.com/deathsbiyfriend-stack/Claude/claude/booster-gold-youtube-0sgear/boostervision/dist/boostervision.user.js
// @downloadURL  https://raw.githubusercontent.com/deathsbiyfriend-stack/Claude/claude/booster-gold-youtube-0sgear/boostervision/dist/boostervision.user.js
// @description  The 25th-century broadcast network, commissioned by Booster Gold: layered character art, animated environment, control room, command palette, queue, chronomarks, cinema & focus modes, stats.
// @author       BOOSTERVISION
// @match        https://www.youtube.com/*
// @exclude      https://www.youtube.com/live_chat*
// @exclude      https://www.youtube.com/embed/*
// @run-at       document-start
// @grant        none
// @noframes
// @license      MIT (code) — artwork credits in the Control Room › About tab
// ==/UserScript==

/*
 * Architecture (one file, small modules, no dependencies)
 * ------------------------------------------------------------------
 *  core      h()/svg() DOM builders (Trusted-Types safe: no innerHTML),
 *            store (localStorage), bus, scheduler, life-cycle registry
 *  assets    base64 → Blob URLs (lazy), optional external asset base
 *  style     theme sheet (auto-removed when the Stylus copy is present)
 *            + component sheet
 *  router    page detection across YouTube's SPA navigation events
 *  modules   boot · env · brand · hero · cameo · jump · toasts · buddy ·
 *            feed · queue · watch (speed/quality/console/marks/float/
 *            cinema/stats) · panel · palette · keys
 * Each module exposes sync() which is idempotent: it is called after
 * navigation and after debounced DOM mutations, and either ensures its
 * UI exists in the right place or tears it down.
 */
(() => {
'use strict';
// At true document-start <html> may not exist yet; wait for it (microseconds) before booting.
const whenRoot = (fn) => {
  if (document.documentElement) return fn();
  const mo = new MutationObserver(() => { if (document.documentElement) { mo.disconnect(); fn(); } });
  mo.observe(document, { childList: true });
};
whenRoot(() => {
  if (window.__BOOSTERVISION__) return;
  window.__BOOSTERVISION__ = true;

  /* ------------------------------------------------------------------ *
   * 0 · BUILD-TIME PAYLOADS (filled by tools/build.py)
   * ------------------------------------------------------------------ */
  const ASSETS = /*__ASSETS__*/ {};
  const THEME_CSS = /*__THEME_CSS__*/ '';
  const COMPONENT_CSS = /*__COMPONENT_CSS__*/ '';
  const INSIGNIA = /*__INSIGNIA__*/ {
    viewBox: '0 0 100 56.87',
    chevron: 'M0.00 0.32 L50.00 11.50 L100.00 0.00 L49.04 56.87 Z',
    star: 'M49.20 15.29 L52.75 25.91 L63.95 25.81 L54.95 32.47 L58.50 43.08 L49.39 36.58 L40.39 43.24 L43.76 32.56 L34.64 26.07 L45.84 25.97 Z',
  };
  const VERSION = '1.0.1';

  /* ------------------------------------------------------------------ *
   * 1 · CORE
   * ------------------------------------------------------------------ */
  const doc = document;
  const root = doc.documentElement;
  const $ = (s, r = doc) => r.querySelector(s);
  const $$ = (s, r = doc) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const SVGNS = 'http://www.w3.org/2000/svg';
  let uid = 0;
  const nextId = (p = 'bv') => `${p}-${++uid}`;

  function append(el, kids) {
    for (const k of kids.flat(Infinity)) {
      if (k == null || k === false) continue;
      el.append(k instanceof Node ? k : doc.createTextNode(String(k)));
    }
    return el;
  }
  function setProps(el, props, isSvg) {
    if (!props) return;
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') isSvg ? el.setAttribute('class', v) : (el.className = v);
      else if (k === 'text') el.textContent = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'ref') v(el);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (!isSvg && (k === 'value' || k === 'checked' || k === 'hidden' || k === 'disabled')) el[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  /** HTML element builder (Trusted Types safe). */
  function h(tag, props, ...kids) { const el = doc.createElement(tag); setProps(el, props, false); return append(el, kids); }
  /** SVG element builder. */
  function s(tag, props, ...kids) { const el = doc.createElementNS(SVGNS, tag); setProps(el, props, true); return append(el, kids); }

  function debounce(fn, ms) {
    let t = 0;
    const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
    d.cancel = () => clearTimeout(t);
    return d;
  }
  function rafThrottle(fn) {
    let queued = false, args;
    return (...a) => { args = a; if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; fn(...args); }); } };
  }
  const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 800 }) : setTimeout(fn, 60));
  const fmtTime = (sec) => {
    sec = Math.max(0, Math.floor(sec));
    const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
    return (hh ? hh + ':' + String(mm).padStart(2, '0') : mm) + ':' + String(ss).padStart(2, '0');
  };
  const fmtDur = (sec) => {
    sec = Math.round(sec);
    if (sec < 60) return sec + 's';
    const m = Math.round(sec / 60);
    return m < 60 ? m + 'm' : Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm';
  };
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const isTyping = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  const vidFromHref = (href) => { try { const u = new URL(href, location.origin); if (u.pathname === '/watch') return u.searchParams.get('v'); const m = u.pathname.match(/^\/shorts\/([\w-]{6,})/); return m ? m[1] : null; } catch { return null; } };
  const thumbUrl = (id) => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`;
  const go = (url) => { location.assign(url); };

  /** Event bus */
  const bus = new EventTarget();
  const on = (type, fn) => { const l = (e) => fn(e.detail); bus.addEventListener(type, l); return () => bus.removeEventListener(type, l); };
  const emit = (type, detail) => bus.dispatchEvent(new CustomEvent(type, { detail }));

  /** Local storage with namespacing, debounced writes, cross-tab sync. */
  const store = (() => {
    const NS = 'boostervision.';
    const cache = new Map();
    const timers = new Map();
    const read = (k, fallback) => {
      if (cache.has(k)) return cache.get(k);
      let v = fallback;
      try { const raw = localStorage.getItem(NS + k); if (raw != null) v = JSON.parse(raw); } catch { /* corrupted → fallback */ }
      cache.set(k, v);
      return v;
    };
    const write = (k, v, now = false) => {
      cache.set(k, v);
      clearTimeout(timers.get(k));
      const flush = () => { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) { console.warn('[BOOSTERVISION] storage full?', e); } };
      now ? flush() : timers.set(k, setTimeout(flush, 400));
    };
    window.addEventListener('storage', (e) => {
      if (!e.key || !e.key.startsWith(NS)) return;
      const k = e.key.slice(NS.length);
      cache.delete(k);
      emit('store:' + k, read(k));
    });
    window.addEventListener('pagehide', () => { for (const [k] of timers) { const v = cache.get(k); try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch { } } });
    return { read, write, NS };
  })();

  /* ------------------------------------------------------------------ *
   * 2 · CONFIGURATION
   * ------------------------------------------------------------------ */
  const DEFAULT_KEYS = {
    panel: 'Alt+KeyB', palette: 'Alt+KeyK', mark: 'Alt+KeyM', queue: 'Alt+KeyQ', next: 'Alt+KeyN',
    cinema: 'Alt+KeyC', focus: 'Alt+KeyF', float: 'Alt+KeyP', art: 'Alt+KeyH',
    faster: 'Alt+Period', slower: 'Alt+Comma',
  };
  const DEFAULTS = {
    v: 1,
    // look & motion
    motion: 'auto', env: true, envIntensity: 0.7, envPauseOnPlay: true, boot: true, transitions: true,
    grain: 0.06, halftone: 0.05, preset: 'gold', accent: '', density: 'comfortable',
    // character
    art: true, artHero: true, artCameos: true, artToasts: true, buddy: true, buddyQuips: true,
    heroSize: 'full', heroPose: 'auto',
    // feed
    cols: 0, thumbScale: 1.035,
    hideShorts: false, hideSections: false, hideMixes: false, hideLive: false, hidePromos: false,
    hideChips: false, hideGuideExtras: false, hideWatched: 0, blockTitles: '', blockChannels: '',
    // viewing
    rememberSpeed: true, speed: 1, quality: 'auto', autoTheater: false,
    cinema: false, cinemaDim: 0.14, ambient: true,
    float: true, floatWidth: 420, floatCorner: 'br',
    focus: false, hideEndcards: false, hideComments: false, hideRelated: false,
    queueAutoplay: true, console: true, progressMarks: true,
    // system
    keys: DEFAULT_KEYS, assetBase: '',
  };
  let cfg = Object.assign({}, DEFAULTS, store.read('config', {}));
  cfg.keys = Object.assign({}, DEFAULT_KEYS, cfg.keys || {});
  function setCfg(patch, { silent = false } = {}) {
    cfg = Object.assign({}, cfg, patch);
    store.write('config', cfg);
    applyConfig();
    emit('config', patch);
    if (!silent) emit('config:user', patch);
  }
  on('store:config', (v) => { cfg = Object.assign({}, DEFAULTS, v || {}); cfg.keys = Object.assign({}, DEFAULT_KEYS, cfg.keys || {}); applyConfig(); emit('config', {}); });

  const PRESETS = {
    gold:      { name: 'Gold Standard',     accent: '#FFD638', gold: '#D4A43C', blue: '#10496D', cobalt: '#246BA6' },
    champagne: { name: 'Champagne Gala',    accent: '#F5D88B', gold: '#C8A45E', blue: '#173F5F', cobalt: '#4E7DA8' },
    cobalt:    { name: 'Cobalt Command',    accent: '#FFD638', gold: '#D4A43C', blue: '#145C91', cobalt: '#3C8FE0' },
    platinum:  { name: 'Platinum Future',   accent: '#E8ECF2', gold: '#A9B3C2', blue: '#1A3550', cobalt: '#5D86B3' },
  };
  const hexToHsl = (hex) => {
    const m = hex.replace('#', '').match(/.{2}/g); if (!m) return [45, 90, 60];
    const [r, g, b] = m.map((x) => parseInt(x, 16) / 255);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let hh = 0, ss = 0; const l = (mx + mn) / 2;
    if (mx !== mn) { const d = mx - mn; ss = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); hh = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh *= 60; }
    return [hh, ss * 100, l * 100];
  };
  const hsl = (hh, ss, l) => `hsl(${hh.toFixed(1)} ${clamp(ss, 0, 100).toFixed(1)}% ${clamp(l, 0, 100).toFixed(1)}%)`;
  /** Generate the metallic gradient family from one base colour. */
  function metalFrom(goldHex) {
    const [hh, ss, l] = hexToHsl(goldHex);
    const c = (dl, ds = 0) => hsl(hh + (dl > 0 ? 3 : -3), ss + ds, l + dl);
    return {
      metal: `linear-gradient(135deg, ${c(-28, -10)} 0%, ${c(0)} 18%, ${c(30, 10)} 32%, ${c(0)} 46%, ${c(-22, -6)} 62%, ${c(20, 6)} 80%, ${c(-10)} 100%)`,
      soft: `linear-gradient(180deg, ${c(26, 6)} 0%, ${c(0)} 52%, ${c(-16)} 100%)`,
      text: `linear-gradient(180deg, ${c(40, 10)} 0%, ${c(22, 6)} 38%, ${c(0)} 60%, ${c(-22, -6)} 100%)`,
    };
  }

  const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const motionLevel = () => (cfg.motion === 'auto' ? (mqReduce.matches ? 'reduced' : 'full') : cfg.motion);

  /** BOOSTERVISION is a night broadcast: run YouTube in its native dark token set so every
   *  first-party component (including ones this theme never names) renders light-on-dark. */
  let darkGuard;
  function forceDark() {
    if (!root.hasAttribute('dark')) root.setAttribute('dark', '');
    if (!darkGuard) {
      darkGuard = new MutationObserver(() => { if (!root.hasAttribute('dark')) root.setAttribute('dark', ''); });
      darkGuard.observe(root, { attributes: true, attributeFilter: ['dark'] });
    }
  }

  function applyConfig() {
    forceDark();
    const m = motionLevel();
    const classes = {
      'bv-js': true,
      'bv-loop': m === 'full',
      'bv-motion-full': m === 'full', 'bv-motion-reduced': m === 'reduced', 'bv-motion-off': m === 'off',
      'bv-motion-forced': cfg.motion === 'full',
      'bv-env-off': !cfg.env,
      'bv-no-grain': !cfg.grain, 'bv-no-halftone': !cfg.halftone,
      'bv-cols': cfg.cols > 0,
      'bv-hide-shorts': cfg.hideShorts, 'bv-hide-sections': cfg.hideSections, 'bv-hide-mixes': cfg.hideMixes,
      'bv-hide-live': cfg.hideLive, 'bv-hide-promos': cfg.hidePromos, 'bv-hide-chips': cfg.hideChips,
      'bv-hide-guide-extras': cfg.hideGuideExtras, 'bv-hide-endcards': cfg.hideEndcards,
      'bv-hide-comments': cfg.hideComments, 'bv-hide-related': cfg.hideRelated,
      'bv-focus': cfg.focus, 'bv-cinema': cfg.cinema,
      'bv-density-compact': cfg.density === 'compact',
    };
    for (const [c, onOff] of Object.entries(classes)) root.classList.toggle(c, !!onOff);
    const p = PRESETS[cfg.preset] || PRESETS.gold;
    const accent = cfg.accent || p.accent;
    const gold = cfg.accent ? hsl(...(([a, b, c]) => [a - 4, b * .8, c * .72])(hexToHsl(cfg.accent))) : p.gold;
    const metal = metalFrom(cfg.accent ? cfg.accent : p.gold === '#D4A43C' ? '#D4A43C' : p.gold);
    const vars = {
      '--bv-yellow': accent, '--bv-gold': gold, '--bv-blue': p.blue, '--bv-cobalt': p.cobalt,
      '--bv-grain-o': String(cfg.grain), '--bv-halftone-o': String(cfg.halftone),
      '--bv-thumb-scale': String(cfg.thumbScale), '--bv-cols': String(cfg.cols || 4),
      '--bv-dim': String(cfg.cinemaDim), '--bv-float-w': cfg.floatWidth + 'px', '--bv-env-o': String(0.35 + cfg.envIntensity * 0.65),
    };
    if (cfg.preset !== 'gold' || cfg.accent) Object.assign(vars, { '--bv-metal': metal.metal, '--bv-metal-soft': metal.soft, '--bv-metal-text': metal.text });
    else for (const k of ['--bv-metal', '--bv-metal-soft', '--bv-metal-text']) root.style.removeProperty(k);
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    root.dataset.bvFloatCorner = cfg.floatCorner;
  }

  /* ------------------------------------------------------------------ *
   * 3 · ASSETS
   * ------------------------------------------------------------------ */
  const assets = (() => {
    const urls = new Map();
    function url(name) {
      if (urls.has(name)) return urls.get(name);
      let u = null;
      if (cfg.assetBase) u = cfg.assetBase.replace(/\/?$/, '/') + name + '.webp';
      else if (ASSETS[name]) {
        try {
          const bin = atob(ASSETS[name].d);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          u = URL.createObjectURL(new Blob([bytes], { type: ASSETS[name].t || 'image/webp' }));
        } catch (e) { console.warn('[BOOSTERVISION] asset decode failed', name, e); }
      }
      urls.set(name, u);
      return u;
    }
    const meta = (name) => ASSETS[name] || null;
    const has = (name) => !!(cfg.assetBase || ASSETS[name]);
    /** <img> that removes its wrapper (data-bv-fallback) gracefully if it cannot load. */
    function img(name, cls, alt = '') {
      const u = url(name);
      const el = h('img', { class: cls || '', alt, decoding: 'async', draggable: 'false' });
      el.addEventListener('error', () => { const w = el.closest('[data-bv-fallback]') || el; w.style.display = 'none'; }, { once: true });
      if (u) el.src = u; else queueMicrotask(() => el.dispatchEvent(new Event('error')));
      return el;
    }
    return { url, meta, has, img };
  })();

  /** Pose library: fractions are relative to the extracted, cropped art. */
  const POSES = {
    'hero-thumbsup': { label: 'Thumbs Up', head: 'hero-thumbsup-head', pivot: [0.39, 0.47], energy: [0.87, 0.70], sparks: [[.50, .64], [.27, .73], [.63, .69], [.95, .80], [.22, .88]] },
    'pose-arms':     { label: 'Arms Crossed', energy: [0.34, 0.66], sparks: [[.60, .42], [.36, .30], [.80, .56]] },
    'pose-stand':    { label: 'Full Figure', energy: [0.26, 0.47], sparks: [[.47, .22], [.60, .44], [.42, .70]] },
    'pose-back':     { label: 'Self-Promotion', energy: [0.79, 0.20], sparks: [[.30, .38], [.56, .30], [.78, .45]] },
    'hero-alarm':    { label: 'Anomaly!', energy: [0.63, 0.13], sparks: [[.46, .46], [.32, .80]] },
  };

  /* ------------------------------------------------------------------ *
   * 4 · GRAPHICS FACTORIES
   * ------------------------------------------------------------------ */
  /** The insignia, vectorised from the supplied banner. */
  function insignia({ cls = '', sheen = false, fill = 'metal', holo = false } = {}) {
    const g = nextId('g'), clip = nextId('c'), sh = nextId('s');
    const svg = s('svg', { viewBox: INSIGNIA.viewBox, class: cls, 'aria-hidden': 'true', focusable: 'false' },
      s('defs', null,
        s('linearGradient', { id: g, x1: '0', y1: '0', x2: '0.35', y2: '1' },
          s('stop', { offset: '0', 'stop-color': '#FFF1BE' }), s('stop', { offset: '.32', 'stop-color': 'var(--bv-yellow, #FFD638)' }),
          s('stop', { offset: '.62', 'stop-color': 'var(--bv-gold, #D4A43C)' }), s('stop', { offset: '1', 'stop-color': '#8A6118' })),
        s('linearGradient', { id: sh, x1: '0', y1: '0', x2: '1', y2: '0' },
          s('stop', { offset: '0', 'stop-color': '#fff', 'stop-opacity': '0' }), s('stop', { offset: '.5', 'stop-color': '#fff', 'stop-opacity': '.95' }), s('stop', { offset: '1', 'stop-color': '#fff', 'stop-opacity': '0' })),
        s('clipPath', { id: clip }, s('path', { d: `${INSIGNIA.chevron} ${INSIGNIA.star}`, 'clip-rule': 'evenodd' }))),
      s('path', { d: `${INSIGNIA.chevron} ${INSIGNIA.star}`, 'fill-rule': 'evenodd', fill: fill === 'metal' ? `url(#${g})` : fill, class: holo ? 'bv-hero__holo' : '' }),
      s('path', { d: INSIGNIA.chevron, fill: 'none', stroke: 'rgba(255,246,210,.55)', 'stroke-width': '.6', 'vector-effect': 'non-scaling-stroke' }),
      sheen ? s('g', { 'clip-path': `url(#${clip})` }, s('rect', { class: 'bv-brand__sheen', x: '-40', y: '-10', width: '36', height: '80', fill: `url(#${sh})`, transform: 'skewX(-20)' })) : null,
    );
    return svg;
  }
  /** GLINT — BOOSTERVISION's original assistant drone (hex-shell, single lens). */
  function glint(cls = '') {
    const g = nextId('gg'), e = nextId('ge');
    return s('svg', { viewBox: '-20 -20 40 40', class: `bv-glint ${cls}`, 'aria-hidden': 'true' },
      s('defs', null,
        s('linearGradient', { id: g, x1: '0', y1: '0', x2: '0', y2: '1' }, s('stop', { offset: '0', 'stop-color': '#FFF0B8' }), s('stop', { offset: '.5', 'stop-color': 'var(--bv-gold,#D4A43C)' }), s('stop', { offset: '1', 'stop-color': '#7E5814' })),
        s('radialGradient', { id: e }, s('stop', { offset: '0', 'stop-color': '#E9FBFF' }), s('stop', { offset: '.45', 'stop-color': '#5FD3FF' }), s('stop', { offset: '1', 'stop-color': '#0C4E8A' }))),
      s('g', { class: 'bv-glint__body' },
        s('path', { d: 'M-17 -2 L-11 -6 L-11 4 Z M17 -2 L11 -6 L11 4 Z', fill: `url(#${g})`, opacity: '.9' }),
        s('polygon', { points: '0,-13 11.3,-6.5 11.3,6.5 0,13 -11.3,6.5 -11.3,-6.5', fill: `url(#${g})`, stroke: '#3A2806', 'stroke-width': '1' }),
        s('polygon', { points: '0,-9 7.8,-4.5 7.8,4.5 0,9 -7.8,4.5 -7.8,-4.5', fill: '#071324' }),
        s('circle', { class: 'bv-glint__ring', r: '7', fill: 'none', stroke: 'rgba(255,214,56,.7)', 'stroke-width': '.8', 'stroke-dasharray': '3 2.2' }),
        s('ellipse', { class: 'bv-glint__eye', rx: '4.2', ry: '4.2', fill: `url(#${e})` }),
        s('circle', { cx: '-1.4', cy: '-1.6', r: '1.1', fill: '#fff', opacity: '.9' }),
        s('path', { d: 'M0 -13 L0 -17', stroke: 'var(--bv-gold,#D4A43C)', 'stroke-width': '1.2' }),
        s('circle', { cy: '-18', r: '1.4', fill: 'var(--bv-yellow,#FFD638)' })));
  }
  const sparkSVG = () => s('svg', { viewBox: '-10 -10 20 20' }, s('path', { d: 'M0 -10 Q1 -1 10 0 Q1 1 0 10 Q-1 1 -10 0 Q-1 -1 0 -10Z', fill: '#FFF6D0' }), s('circle', { r: '2.2', fill: '#fff' }));
  const ICONS = {
    look: () => s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6' }, s('path', { d: 'M3 5 L12 8 L21 5 L12 21 Z' }), s('path', { d: 'M12 11 l1 2.2 2.3.1-1.8 1.4.7 2.3-2.2-1.3-2 1.3.6-2.3-1.8-1.4 2.3-.1z', fill: 'currentColor', stroke: 'none' })),
    feed: () => s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6' }, s('rect', { x: '3', y: '4', width: '8', height: '7' }), s('rect', { x: '13', y: '4', width: '8', height: '7' }), s('rect', { x: '3', y: '13', width: '8', height: '7' }), s('rect', { x: '13', y: '13', width: '8', height: '7' })),
    view: () => s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6' }, s('rect', { x: '2.5', y: '5', width: '19', height: '12' }), s('path', { d: 'M10 8.5 L15 11 L10 13.5 Z', fill: 'currentColor' }), s('path', { d: 'M7 20 H17' })),
    archive: () => s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6' }, s('path', { d: 'M6 3 H18 V21 L12 16.5 L6 21 Z' })),
    stats: () => s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6' }, s('path', { d: 'M4 20 V11 M10 20 V5 M16 20 V9 M22 20 H2' })),
    keys: () => s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6' }, s('rect', { x: '2.5', y: '6', width: '19', height: '12', rx: '1' }), s('path', { d: 'M6 10h1M9 10h1M12 10h1M15 10h1M18 10h0M7 14h10' })),
    about: () => s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6' }, s('circle', { cx: '12', cy: '12', r: '9' }), s('path', { d: 'M12 11 V17 M12 7.5 V8' })),
  };

  /* ------------------------------------------------------------------ *
   * 5 · STYLES
   * ------------------------------------------------------------------ */
  const styles = (() => {
    let theme, comp, fonts;
    function inject() {
      const host = doc.head || root;
      if (!comp) {
        if (THEME_CSS) { theme = h('style', { id: 'bv-theme-css' }); theme.textContent = THEME_CSS; host.append(theme); }
        comp = h('style', { id: 'bv-component-css' }); comp.textContent = COMPONENT_CSS; host.append(comp);
        if (!THEME_CSS) { fonts = h('link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=Syncopate:wght@400;700&display=swap' }); host.append(fonts); }
      }
    }
    /** If the Stylus edition is active it sets --bv-stylus:1; drop our duplicate theme. */
    function dedupe() {
      if (theme && getComputedStyle(root).getPropertyValue('--bv-stylus').trim() === '1') { theme.remove(); theme = null; }
    }
    /** Keep our sheets last in <head> so they win ties against late YouTube sheets. */
    function keepLast() { const hd = doc.head; if (!hd) return; if (comp && hd.lastElementChild !== comp) { if (theme) hd.append(theme); hd.append(comp); } }
    return { inject, dedupe, keepLast };
  })();

  /* ------------------------------------------------------------------ *
   * 6 · ROUTER
   * ------------------------------------------------------------------ */
  const router = (() => {
    let page = 'other';
    function detect() {
      const p = location.pathname;
      if (p === '/' || p === '') return 'home';
      if (p.startsWith('/watch')) return 'watch';
      if (p.startsWith('/results')) return 'search';
      if (p.startsWith('/shorts')) return 'shorts';
      if (p.startsWith('/feed/subscriptions')) return 'subs';
      if (p.startsWith('/feed/history')) return 'history';
      if (p.startsWith('/feed/library') || p.startsWith('/feed/you') || p.startsWith('/feed/playlists')) return 'library';
      if (p.startsWith('/playlist')) return 'playlist';
      if (p.startsWith('/feed/')) return 'feed';
      if (/^\/(@|channel\/|c\/|user\/)/.test(p)) return 'channel';
      return 'other';
    }
    function update() {
      const next = detect();
      root.dataset.bvPage = next;
      if (next !== page) { const prev = page; page = next; emit('page', { page, prev }); }
      emit('route', { page });
    }
    return { update, get page() { return page; } };
  })();
  const LABELS = { home: 'BROADCAST DECK', watch: 'SCREENING ROOM', search: 'ARCHIVE DESK', shorts: 'BULLETIN FEED', subs: 'YOUR SPONSORS', history: 'TEMPORAL LOG', library: 'COLLECTION VAULT', playlist: 'COLLECTION VAULT', feed: 'NETWORK FEED', channel: 'TALENT PROFILE', other: 'NETWORK' };

  /* ------------------------------------------------------------------ *
   * 7 · BOOT SEQUENCE (non-blocking: pointer-events:none, ≤1.5s, any input skips)
   * ------------------------------------------------------------------ */
  const boot = (() => {
    function run() {
      if (!cfg.boot || motionLevel() !== 'full') return;
      try { if (sessionStorage.getItem('bv.booted')) return; sessionStorage.setItem('bv.booted', '1'); } catch { return; }
      // Fragment the chevron into a fan of triangles around the star centre.
      const nums = INSIGNIA.chevron.match(/-?\d+(\.\d+)?/g).map(Number);
      const P = [[nums[0], nums[1]], [nums[2], nums[3]], [nums[4], nums[5]], [nums[6], nums[7]]];
      const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const ring = [P[0], mid(P[0], P[1]), P[1], mid(P[1], P[2]), P[2], mid(P[2], P[3]), P[3], mid(P[3], P[0])];
      const C = [50, 27];
      const g = nextId('bg'), sw = nextId('bs'), cl = nextId('bc');
      const frags = ring.map((p, i) => {
        const q = ring[(i + 1) % ring.length];
        return s('polygon', {
          class: 'bv-boot__frag', points: `${C.join(',')} ${p.join(',')} ${q.join(',')}`, fill: `url(#${g})`, stroke: '#FFE9A8', 'stroke-width': '.25',
          style: `--d:${(i * 0.06).toFixed(2)}s;--tx:${rand(-80, 80).toFixed(0)}px;--ty:${rand(-60, 60).toFixed(0)}px;--r:${rand(-140, 140).toFixed(0)}deg`,
        });
      });
      const svg = s('svg', { class: 'bv-boot__mark', viewBox: '-4 -4 108 66' },
        s('defs', null,
          s('linearGradient', { id: g, x1: '0', y1: '0', x2: '.3', y2: '1' }, s('stop', { offset: '0', 'stop-color': '#FFF1BE' }), s('stop', { offset: '.4', 'stop-color': '#FFD638' }), s('stop', { offset: '1', 'stop-color': '#A87A22' })),
          s('linearGradient', { id: sw, x1: '0', x2: '1' }, s('stop', { offset: '0', 'stop-color': '#fff', 'stop-opacity': '0' }), s('stop', { offset: '.5', 'stop-color': '#fff', 'stop-opacity': '.95' }), s('stop', { offset: '1', 'stop-color': '#fff', 'stop-opacity': '0' })),
          s('clipPath', { id: cl }, s('path', { d: INSIGNIA.chevron }))),
        ...frags,
        s('path', { class: 'bv-boot__star', d: INSIGNIA.star, fill: '#0A1F37' }),
        s('g', { 'clip-path': `url(#${cl})` }, s('rect', { class: 'bv-boot__sweep', x: '-30', y: '-10', width: '26', height: '90', fill: `url(#${sw})`, transform: 'skewX(-18)' })));
      const yr = new Date().getFullYear();
      const el = h('div', { id: 'bv-boot', role: 'presentation', 'aria-hidden': 'true' },
        h('div', { class: 'bv-boot__stack' }, svg,
          h('div', { class: 'bv-boot__word bv-metal-text', text: 'BOOSTERVISION' }),
          h('div', { class: 'bv-boot__bar' }, h('i')),
          h('div', { class: 'bv-boot__meta', text: `Temporal signal locked · 2462 → ${yr}` })),
        h('div', { class: 'bv-boot__skip', text: 'Any key or click skips' }));
      root.append(el);
      let done = false;
      const finish = () => {
        if (done) return; done = true;
        el.classList.add('is-out');
        setTimeout(() => el.remove(), 750);
        for (const t of ['pointerdown', 'keydown', 'wheel']) window.removeEventListener(t, finish, true);
      };
      for (const t of ['pointerdown', 'keydown', 'wheel']) window.addEventListener(t, finish, { capture: true, passive: true });
      setTimeout(finish, 1500);
    }
    return { run };
  })();

  /* ------------------------------------------------------------------ *
   * 8 · ENVIRONMENT — temporal corridor canvas (2D, 30fps cap, auto-pausing)
   * ------------------------------------------------------------------ */
  const env = (() => {
    let canvas, ctx, raf = 0, W = 0, H = 0, dpr = 1, last = 0, t0 = performance.now();
    let chevrons = [], dust = [], streak = null, nextStreak = 0;
    const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
    let chevPath;
    let blocked = false; // e.g. video playing
    function build() {
      const n = INSIGNIA.chevron.match(/-?\d+(\.\d+)?/g).map(Number);
      chevPath = new Path2D(`M${n[0] - 50} ${n[1] - 28} L${n[2] - 50} ${n[3] - 28} L${n[4] - 50} ${n[5] - 28} L${n[6] - 50} ${n[7] - 28} Z`);
      const k = cfg.envIntensity;
      chevrons = Array.from({ length: Math.round(6 + 12 * k) }, () => spawnChevron(true));
      dust = Array.from({ length: Math.round(30 + 70 * k) }, () => ({ x: Math.random(), y: Math.random(), z: Math.random(), p: Math.random() * 6.28 }));
    }
    function spawnChevron(anywhere) {
      const z = Math.pow(Math.random(), 1.6);
      return { x: Math.random(), y: anywhere ? Math.random() : 1.1, z, r: rand(-.4, .4), vr: rand(-.02, .02), fill: Math.random() < .25 };
    }
    function resize() {
      if (!canvas) return;
      dpr = Math.min(window.devicePixelRatio || 1, cfg.envIntensity > .8 ? 1.5 : 1);
      W = innerWidth; H = innerHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(performance.now(), true);
    }
    function onMove(e) { mouse.x = e.clientX / W - .5; mouse.y = e.clientY / H - .5; }
    function draw(now, force) {
      const t = (now - t0) / 1000;
      const k = cfg.envIntensity;
      mouse.sx += (mouse.x - mouse.sx) * .05; mouse.sy += (mouse.y - mouse.sy) * .05;
      ctx.clearRect(0, 0, W, H);
      // perspective floor
      const hz = H * .64, vpx = W * .5 - mouse.sx * 60;
      ctx.lineWidth = 1;
      const grad = ctx.createLinearGradient(0, hz, 0, H);
      grad.addColorStop(0, 'rgba(255,214,56,0)'); grad.addColorStop(1, `rgba(255,214,56,${.10 * k + .03})`);
      ctx.strokeStyle = grad;
      ctx.beginPath();
      for (let i = -14; i <= 14; i++) { ctx.moveTo(vpx, hz); ctx.lineTo(vpx + i * W * .11, H); }
      const speed = motionLevel() === 'full' ? .12 : 0;
      for (let i = 0; i < 14; i++) {
        const z = ((i / 14) + t * speed) % 1;
        const y = hz + (H - hz) * Math.pow(z, 2.3);
        ctx.moveTo(0, y); ctx.lineTo(W, y);
      }
      ctx.stroke();
      // horizon glow
      const hg = ctx.createRadialGradient(vpx, hz, 0, vpx, hz, W * .5);
      hg.addColorStop(0, `rgba(36,107,166,${.18 * k})`); hg.addColorStop(1, 'rgba(36,107,166,0)');
      ctx.fillStyle = hg; ctx.fillRect(0, hz - H * .3, W, H * .6);
      // star dust
      for (const d of dust) {
        const a = (.25 + .75 * Math.abs(Math.sin(d.p + t * (.6 + d.z)))) * (.15 + .35 * d.z) * k;
        ctx.fillStyle = `rgba(245,216,139,${a.toFixed(3)})`;
        const x = (d.x * W - mouse.sx * 30 * d.z + W) % W, y = (d.y * H - mouse.sy * 20 * d.z + H) % H;
        ctx.fillRect(x, y, 1 + d.z, 1 + d.z);
      }
      // drifting insignia chevrons
      for (let i = 0; i < chevrons.length; i++) {
        const c = chevrons[i];
        if (speed) { c.y -= (.00025 + .0009 * c.z); c.r += c.vr * .05; }
        if (c.y < -.15) chevrons[i] = spawnChevron(false);
        const size = .12 + .55 * c.z;
        const x = c.x * W - mouse.sx * 80 * c.z, y = c.y * H - mouse.sy * 50 * c.z;
        ctx.save(); ctx.translate(x, y); ctx.rotate(c.r); ctx.scale(size, size);
        const a = (.04 + .16 * c.z) * k;
        if (c.fill) { ctx.fillStyle = `rgba(212,164,60,${(a * .55).toFixed(3)})`; ctx.fill(chevPath); }
        ctx.strokeStyle = `rgba(255,214,56,${a.toFixed(3)})`; ctx.lineWidth = 1.2 / size; ctx.stroke(chevPath);
        ctx.restore();
      }
      // occasional temporal streak
      if (speed && !streak && now > nextStreak) streak = { y: rand(.08, .5) * H, x: -.2 * W, v: rand(18, 30) };
      if (streak) {
        streak.x += streak.v * 2;
        const sg = ctx.createLinearGradient(streak.x - 300, 0, streak.x, 0);
        sg.addColorStop(0, 'rgba(255,214,56,0)'); sg.addColorStop(1, `rgba(255,240,200,${.45 * k})`);
        ctx.fillStyle = sg; ctx.fillRect(streak.x - 300, streak.y, 300, 1.2);
        if (streak.x > W + 320) { streak = null; nextStreak = now + rand(6000, 14000); }
      }
    }
    function loop(now) {
      raf = 0;
      if (!canvas || doc.hidden || blocked) return;
      if (now - last >= 33) { last = now; draw(now); }
      if (motionLevel() === 'full') raf = requestAnimationFrame(loop);
    }
    function kick() { if (!raf && canvas && !doc.hidden && !blocked) raf = requestAnimationFrame(loop); }
    function start() {
      if (canvas) return;
      canvas = h('canvas', { id: 'bv-env', 'aria-hidden': 'true' });
      ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) { canvas = null; return; }
      (doc.body || root).prepend(canvas);
      build(); resize();
      window.addEventListener('resize', onResize, { passive: true });
      window.addEventListener('pointermove', onMove, { passive: true });
      doc.addEventListener('visibilitychange', kick);
      kick();
    }
    const onResize = debounce(resize, 150);
    function stop() {
      if (!canvas) return;
      cancelAnimationFrame(raf); raf = 0;
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      doc.removeEventListener('visibilitychange', kick);
      canvas.width = canvas.height = 0; canvas.remove(); canvas = null; ctx = null;
    }
    function sync() {
      const want = cfg.env && motionLevel() !== 'off';
      if (want) { start(); if (canvas && !canvas.isConnected) (doc.body || root).prepend(canvas); kick(); } else stop();
    }
    function setBlocked(b) { blocked = b; if (!b) kick(); }
    on('config', (p) => { if ('envIntensity' in p && canvas) { build(); resize(); } sync(); });
    return { sync, setBlocked };
  })();

  /* ------------------------------------------------------------------ *
   * 9 · MASTHEAD BRAND + ON-AIR CLOCK + CONTROL ROOM BUTTON
   * ------------------------------------------------------------------ */
  const brand = (() => {
    let clockEl, timer = 0;
    function make() {
      return h('span', { class: 'bv-brand', 'aria-label': 'BOOSTERVISION home' },
        insignia({ cls: 'bv-brand__mark', sheen: true }),
        h('span', { class: 'bv-brand__words' },
          h('span', { class: 'bv-brand__name' }, h('b', { text: 'BOOSTER' }), h('i', { text: 'VISION' })),
          h('span', { class: 'bv-brand__sub', text: 'NETWORK · EST. 2462' })));
    }
    function tick() {
      if (!clockEl || doc.hidden) return;
      const d = new Date();
      clockEl.textContent = '';
      append(clockEl, [h('span', { class: 'bv-dot bv-pulse' }), 'ON AIR · CH 25 · ', h('b', { text: `${d.getFullYear() + 436}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}` }), ' ', d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })]);
    }
    function sync() {
      for (const a of $$('ytd-topbar-logo-renderer a#logo')) if (!a.querySelector('.bv-brand')) a.append(make());
      const start = $('ytd-masthead #start');
      if (start && !start.querySelector('.bv-onair')) {
        clockEl = h('div', { class: 'bv-onair', title: 'Broadcasting from the 25th century (local time + 436 years)' });
        start.append(clockEl); tick();
        if (!timer) timer = setInterval(tick, 30000);
      }
      const end = $('ytd-masthead #end');
      if (end && !end.querySelector('.bv-mast-btn')) {
        end.prepend(h('button', { class: 'bv-mast-btn', type: 'button', title: `BOOSTERVISION Control Room (${keyLabel(cfg.keys.panel)})`, 'aria-label': 'Open BOOSTERVISION Control Room', onclick: () => panel.toggle() }, glint()));
      }
    }
    return { sync };
  })();

  /* ------------------------------------------------------------------ *
   * 10 · LAYERED CHARACTER RIG (shared by hero + cameos)
   * ------------------------------------------------------------------ */
  function rig(poseName, { sparks = true } = {}) {
    const pose = POSES[poseName] || POSES['hero-thumbsup'];
    const m = assets.meta(poseName);
    const ar = m ? m.w / m.h : 0.78;
    const base = assets.url(poseName), gold = assets.url(poseName + '-gold');
    const el = h('div', { class: 'bv-host', 'data-bv-fallback': '', style: `--ar:${ar.toFixed(4)};--gx:${pose.energy[0] * 100}%;--gy:${pose.energy[1] * 100}%;--pivot-x:${(pose.pivot || [.5, .5])[0] * 100}%;--pivot-y:${(pose.pivot || [.5, .5])[1] * 100}%` });
    const rigEl = h('div', { class: 'bv-host__rig' });
    rigEl.append(assets.img(poseName, 'bv-host__base', ''));
    if (pose.head && assets.has(pose.head)) rigEl.append(assets.img(pose.head, 'bv-host__head', ''));
    if (base) rigEl.append(h('div', { class: 'bv-host__layer bv-host__rim', style: `-webkit-mask-image:url("${base}");mask-image:url("${base}")` }));
    if (gold) rigEl.append(h('div', { class: 'bv-host__layer bv-host__sheen', style: `-webkit-mask-image:url("${gold}");mask-image:url("${gold}")` }));
    rigEl.append(h('div', { class: 'bv-host__energy' }));
    if (sparks) pose.sparks.forEach(([x, y], i) => rigEl.append(h('div', { class: 'bv-spark', style: `left:${x * 100}%;top:${y * 100}%;--d:${(3 + i * .7).toFixed(1)}s;--delay:${(i * 1.3).toFixed(1)}s` }, sparkSVG())));
    el.append(rigEl);
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', `Booster Gold — ${pose.label}`);
    return el;
  }
  const autoPose = () => {
    const opts = ['hero-thumbsup', 'pose-arms', 'pose-stand', 'pose-back'];
    let i = 0; try { i = (+sessionStorage.getItem('bv.pose') || 0); sessionStorage.setItem('bv.pose', String(i + 1)); } catch { }
    return i === 0 ? 'hero-thumbsup' : opts[i % opts.length];
  };

  /* ------------------------------------------------------------------ *
   * 11 · HOME — "THE BROADCAST DECK"
   * ------------------------------------------------------------------ */
  const ADS = [
    'GOLDSTAR™ Visor Polish — for heroes who refuse to squint',
    'Booster Gold Action Figure — now with extra-firm thumbs-up grip',
    'This broadcast brought to you by Michael Jon Carter Enterprises',
    'Paradox-Proof Mutual · Time-travel insurance with no fine print (yet)',
    'Visit the 25th-Century Space Museum — some exhibits may be on loan',
    'Sponsored heroism · competitive rates · spectacular results',
    'Now hiring: one sidekick. Must love robots and paperwork',
    'Gold Standard Outfitters · flight harnesses financed in any century',
    'BOOSTERVISION Premium: all the gold, none of the interruptions',
  ];
  const hero = (() => {
    let el, io, visible = false, poseName;
    const onMove = rafThrottle((e) => {
      if (!el || !visible || motionLevel() !== 'full') return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--px', (((e.clientX - r.left) / r.width) - .5).toFixed(3));
      el.style.setProperty('--py', (((e.clientY - r.top) / r.height) - .5).toFixed(3));
    });
    function greeting() {
      const hr = new Date().getHours();
      if (hr < 5) return ['The Late-Late', 'Show'];
      if (hr < 12) return ['Morning', 'Broadcast'];
      if (hr < 17) return ['Matinee', 'Feature'];
      if (hr < 22) return ['Prime-Time', 'Spectacular'];
      return ['The Late', 'Edition'];
    }
    function stat(v, l) { return h('div', { class: 'bv-hero__stat' }, h('b', { text: v }), h('span', { text: l })); }
    function build() {
      const [g1, g2] = greeting();
      const q = queue.list().length, marks = chrono.count(), today = stats.today();
      poseName = cfg.heroPose === 'auto' ? autoPose() : cfg.heroPose;
      const doubled = [...ADS, ...ADS].map((t) => h('span', { class: 'bv-ticker__item', text: t }));
      const showArt = cfg.art && cfg.artHero && assets.has(poseName);
      el = h('section', { id: 'bv-hero', 'data-size': cfg.heroSize, 'aria-label': 'BOOSTERVISION broadcast deck' },
        h('div', { class: 'bv-hero__frame' },
          h('div', { class: 'bv-hero__rays' }), h('div', { class: 'bv-hero__grid' }), h('div', { class: 'bv-hero__halftone' }),
          h('div', { class: 'bv-hero__insignia' }, insignia({ holo: true })),
          h('div', { class: 'bv-hero__scan' })),
        showArt ? rig(poseName) : null,
        h('div', { class: 'bv-hero__copy' },
          h('div', { class: 'bv-eyebrow' }, h('span', { class: 'bv-dot bv-pulse' }), 'Live from 2462 · Channel 25 · Signal 98.6%'),
          h('h2', { class: 'bv-hero__title' }, g1, h('br'), g2),
          h('p', { class: 'bv-hero__lede' }, 'Welcome back to BOOSTERVISION — the only network broadcasting across five centuries. Proudly sponsored by ', h('em', { text: 'Booster Gold' }), ', who insists you call him a legend.'),
          h('div', { class: 'bv-hero__stats' }, stat(fmtDur(today.sec), 'Watched today'), stat(String(q), 'In your lineup'), stat(String(marks), 'Chronomarks')),
          h('div', { class: 'bv-hero__actions' },
            q ? h('button', { class: 'bv-btn bv-btn--gold', type: 'button', onclick: () => queue.playNext() }, `▶ Resume lineup (${q})`)
              : h('button', { class: 'bv-btn bv-btn--gold', type: 'button', onclick: focusSearch }, '⌕ Search the archive'),
            h('button', { class: 'bv-btn', type: 'button', onclick: () => palette.open() }, 'Command ', h('span', { class: 'bv-kbd', text: keyLabel(cfg.keys.palette) })),
            h('button', { class: 'bv-btn bv-btn--ghost', type: 'button', onclick: () => panel.open() }, 'Control room'))),
        h('div', { class: 'bv-ticker', 'aria-hidden': 'true', style: `--tick-dur:${ADS.length * 9}s` },
          h('div', { class: 'bv-ticker__label', text: 'Sponsored' }), h('div', { class: 'bv-ticker__track' }, doubled)),
        h('button', { class: 'bv-btn bv-btn--ghost bv-btn--sm bv-hero__close', type: 'button', title: cfg.heroSize === 'full' ? 'Compact the deck' : 'Expand the deck', 'aria-label': 'Toggle broadcast deck size',
          onclick: () => setCfg({ heroSize: cfg.heroSize === 'full' ? 'compact' : 'full' }) }, cfg.heroSize === 'full' ? '–' : '+'),
        h('p', { class: 'bv-focus-note', text: 'Focus mode is on — recommendations are off the air. Search, or open your lineup.' }));
      io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; el && el.classList.toggle('bv-offscreen', !visible); });
      io.observe(el);
      window.addEventListener('pointermove', onMove, { passive: true });
    }
    function destroy() {
      if (!el) return;
      io && io.disconnect(); io = null;
      window.removeEventListener('pointermove', onMove);
      el.remove(); el = null;
    }
    function sync() {
      const want = router.page === 'home' && cfg.heroSize !== 'off';
      if (!want) return destroy();
      const browse = $('ytd-browse[page-subtype="home"]:not([hidden])');
      const grid = browse && $('ytd-rich-grid-renderer', browse);
      if (!grid || !grid.parentElement) return;
      if (!el) build();
      if (el.nextElementSibling !== grid || el.parentElement !== grid.parentElement) grid.parentElement.insertBefore(el, grid);
    }
    function rebuild() { destroy(); sync(); }
    on('config:user', (p) => { if (['heroSize', 'heroPose', 'art', 'artHero', 'preset', 'accent'].some((k) => k in p)) rebuild(); });
    on('queue', () => { if (el) rebuild(); });
    return { sync, rebuild };
  })();
  function focusSearch() { const i = $('input.ytSearchboxComponentInput, input#search, yt-searchbox input'); if (i) { i.focus(); i.select && i.select(); } }

  /* ------------------------------------------------------------------ *
   * 12 · PAGE CAMEOS (only in genuinely empty gutters)
   * ------------------------------------------------------------------ */
  const cameo = (() => {
    const MAP = {
      search: ['pose-arms', 'Archive desk', 'Researching history? I am most of it.'],
      subs: ['pose-stand', 'Your sponsors', 'Channels you officially endorse'],
      channel: ['pose-back', 'Talent profile', 'Almost as famous as me'],
      history: ['hero-alarm', 'Temporal log', 'Careful — that is the past'],
      library: ['pose-stand', 'Collection vault', 'Curated by a legend'],
      playlist: ['pose-arms', 'Collection vault', 'Excellent taste. Mine, mostly.'],
      feed: ['pose-stand', 'Network feed', 'Live across the timeline'],
    };
    let el, current;
    function contentRight() {
      const pageEl = $('ytd-page-manager > :not([hidden])');
      if (!pageEl) return innerWidth;
      const c = $('#primary', pageEl) || $('#contents', pageEl) || pageEl;
      const r = c.getBoundingClientRect();
      // inner content may be narrower than #primary: probe the widest visible child row
      let right = r.right;
      const inner = $('ytd-section-list-renderer > #contents, ytd-rich-grid-renderer > #contents, #contents', c);
      if (inner) { const kids = Array.from(inner.children).slice(0, 8); right = Math.max(...kids.map((k) => k.getBoundingClientRect().right).filter((x) => x > 0), 0) || r.right; }
      return right;
    }
    const place = debounce(() => {
      if (!el) return;
      const gap = innerWidth - contentRight() - 16;
      const ok = gap >= 190 && innerHeight > 620;
      const w = Math.min(gap, 320);
      el.style.setProperty('--w', w + 'px');
      el.classList.toggle('is-on', ok);
      root.style.setProperty('--bv-cameo-w', ok ? w + 'px' : '0px');
    }, 220);
    function destroy() { root.style.setProperty('--bv-cameo-w', '0px'); if (el) { el.remove(); el = null; current = null; window.removeEventListener('resize', place); } }
    function sync() {
      const spec = MAP[router.page];
      if (!spec || !cfg.art || !cfg.artCameos || cfg.focus || !assets.has(spec[0])) return destroy();
      if (current !== router.page) {
        destroy();
        current = router.page;
        el = h('div', { id: 'bv-cameo', 'aria-hidden': 'true' }, rig(spec[0], { sparks: true }),
          h('div', { class: 'bv-cameo__tag' }, spec[1], h('small', { text: spec[2] })));
        doc.body.append(el);
        window.addEventListener('resize', place, { passive: true });
      }
      place();
    }
    return { sync, destroy };
  })();

  /* ------------------------------------------------------------------ *
   * 13 · TEMPORAL-JUMP TRANSITION
   * ------------------------------------------------------------------ */
  const jump = (() => {
    let el, label, tm = 0;
    function ensure() {
      if (el) return;
      label = h('div', { class: 'bv-jump__label' });
      el = h('div', { id: 'bv-jump', 'aria-hidden': 'true' }, h('div', { class: 'bv-jump__glitch' }), h('div', { class: 'bv-jump__beam' }), label);
      doc.body.append(el);
    }
    function start(url) {
      if (!cfg.transitions || motionLevel() !== 'full') return;
      ensure();
      let dest = 'NETWORK';
      try { dest = LABELS[pageFromPath(new URL(url, location.origin).pathname)] || dest; } catch { /* keep default */ }
      label.textContent = `TIME-JUMP › ${dest}`;
      el.classList.remove('is-on'); void el.offsetWidth; el.classList.add('is-on');
      clearTimeout(tm); tm = setTimeout(() => el && el.classList.remove('is-on'), 760);
    }
    function arrive() {
      if (!cfg.transitions || motionLevel() !== 'full') return;
      root.classList.add('bv-arrive');
      setTimeout(() => root.classList.remove('bv-arrive'), 480);
    }
    return { start, arrive };
  })();
  function pageFromPath(p) {
    if (p === '/' || p === '') return 'home';
    if (p.startsWith('/watch')) return 'watch';
    if (p.startsWith('/results')) return 'search';
    if (p.startsWith('/shorts')) return 'shorts';
    if (p.startsWith('/feed/subscriptions')) return 'subs';
    if (p.startsWith('/feed/history')) return 'history';
    if (p.startsWith('/playlist')) return 'playlist';
    if (p.startsWith('/feed/')) return 'library';
    if (/^\/(@|channel\/|c\/|user\/)/.test(p)) return 'channel';
    return 'other';
  }

  /* ------------------------------------------------------------------ *
   * 14 · TOASTS & ACHIEVEMENTS
   * ------------------------------------------------------------------ */
  const toast = (() => {
    let wrap; let lastKey = ''; let lastAt = 0;
    function ensure() { if (!wrap || !wrap.isConnected) { wrap = h('div', { id: 'bv-toasts', role: 'status', 'aria-live': 'polite' }); doc.body.append(wrap); } }
    /** art: 'thumbs' | 'alarm' | 'chibi' | 'glint' */
    function show({ art = 'glint', kicker = 'BOOSTERVISION', title, body = '', ms = 4200, actions = [], tone = '' } = {}) {
      if (!doc.body) return null;
      const key = kicker + title;
      if (key === lastKey && Date.now() - lastAt < 2500) return null;
      lastKey = key; lastAt = Date.now();
      ensure();
      const useArt = cfg.art && cfg.artToasts;
      let artEl;
      if (art === 'thumbs' && useArt && assets.has('hero-thumbsup')) artEl = h('div', { class: 'bv-toast__art', 'data-bv-fallback': '' }, assets.img('hero-thumbsup'));
      else if (art === 'alarm' && useArt && assets.has('hero-alarm')) artEl = h('div', { class: 'bv-toast__art bv-toast__art--alarm', 'data-bv-fallback': '' }, assets.img('hero-alarm'));
      else if (art === 'chibi' && useArt && assets.has('chibi')) artEl = h('div', { class: 'bv-toast__art bv-toast__art--chibi', 'data-bv-fallback': '' }, assets.img('chibi'));
      else artEl = h('div', { class: 'bv-toast__art bv-toast__art--glint' }, glint());
      const close = () => { t.classList.add('is-out'); setTimeout(() => t.remove(), 360); };
      const t = h('div', { class: `bv-toast ${tone ? 'bv-toast--' + tone : ''}` }, artEl,
        h('div', null,
          h('div', { class: 'bv-toast__kicker', text: kicker }),
          h('div', { class: 'bv-toast__title', text: title }),
          body ? h('div', { class: 'bv-toast__body', text: body }) : null,
          actions.length ? h('div', { class: 'bv-toast__actions' }, actions.map((a) => h('button', { class: `bv-btn bv-btn--sm ${a.gold ? 'bv-btn--gold' : ''}`, type: 'button', onclick: () => { a.run(); close(); } }, a.label))) : null),
        ms ? h('div', { class: 'bv-toast__meter', style: `--t:${ms}ms` }) : null);
      wrap.append(t);
      while (wrap.children.length > 3) wrap.firstElementChild.remove();
      let timer = ms ? setTimeout(close, ms) : 0;
      t.addEventListener('pointerenter', () => { clearTimeout(timer); const mtr = t.querySelector('.bv-toast__meter'); if (mtr) mtr.style.animationPlayState = 'paused'; });
      t.addEventListener('pointerleave', () => { if (ms) timer = setTimeout(close, 1600); });
      t.close = close;
      return t;
    }
    return { show };
  })();

  /* ------------------------------------------------------------------ *
   * 15 · COMPANION — the chibi (draggable, reactive, sleepy)
   * ------------------------------------------------------------------ */
  const QUIPS = {
    poke: [
      'Booster Gold, at your service. Autographs are free today. Mostly.',
      'This broadcast? Sponsored by me. You are welcome.',
      'Fun fact: where I come from, this website is a museum exhibit.',
      'Thumbs up if you are having fun. I will go first.',
      'I would tell you how this video ends, but spoilers are a temporal crime.',
      'Every hero needs a good sponsor. And a great jawline. I have both.',
      'GLINT says I talk too much. GLINT is wrong.',
      `Pro tip: ${'Alt+K'} opens the command palette. I named it. Not really.`,
      'Drag me anywhere. I look good from every angle.',
    ],
    search: ['Searching the archives? I am probably in there somewhere.', 'Good query. Very heroic.', 'Research! The boring part of time travel.'],
    like: ['A like! That is practically an endorsement deal.', 'Now THAT is a thumbs-up.'],
    sub: ['Subscribed! Welcome to the fan club.', 'Another sponsor for the roster!'],
    end: ['Transmission complete. Encore?', 'Roll credits! Mine should be first.'],
    settings: ['Ooh, redecorating. Keep the gold gold.', 'Looking sharp. Almost as sharp as me.', 'Bold choice. I respect it.'],
    wake: ['Huh? I was not asleep. I was meditating on my brand.', 'I am up! Who needs me?'],
    queue: ['Added to the lineup!', 'Programming genius. Truly.'],
    mark: ['Chronomark set. History will remember this moment.', 'Pinned in time. Nice.'],
    late: ['It is late. Even legends need sleep. Not me, though.'],
  };
  const buddy = (() => {
    let el, bubble, bubbleT = 0, idleT = 0, sleeping = false;
    const pos = () => store.read('buddy', null);
    function say(kind, force = false) {
      if (!el || (!cfg.buddyQuips && !force)) return;
      const line = typeof kind === 'string' && QUIPS[kind] ? pick(QUIPS[kind]) : String(kind);
      bubble.textContent = line;
      bubble.classList.add('is-on');
      clearTimeout(bubbleT);
      bubbleT = setTimeout(() => bubble.classList.remove('is-on'), 3800 + line.length * 25);
    }
    function react(cls) { if (!el) return; el.classList.remove('is-hop', 'is-spin'); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el && el.classList.remove(cls), 900); }
    function wake() {
      clearTimeout(idleT);
      if (sleeping) { sleeping = false; el && el.classList.remove('is-sleep'); say('wake'); }
      idleT = setTimeout(() => { if (el) { sleeping = true; el.classList.add('is-sleep'); bubble.classList.remove('is-on'); } }, 4 * 60 * 1000);
    }
    const onActivity = debounce(wake, 400);
    function placeAt(x, y, save) {
      const w = el.offsetWidth || 84, hh = el.offsetHeight || 103;
      x = clamp(x, 4, innerWidth - w - 4); y = clamp(y, 60, innerHeight - hh - 4);
      el.style.setProperty('--x', x + 'px'); el.style.setProperty('--y', y + 'px');
      el.dataset.placed = '1';
      const side = x + w / 2 < innerWidth / 2 ? 'left' : 'right';
      el.dataset.side = side; root.dataset.bvCompanionSide = side;
      if (save) store.write('buddy', { fx: x / innerWidth, fy: y / innerHeight });
    }
    function build() {
      bubble = h('div', { class: 'bv-bubble', role: 'status', 'aria-live': 'polite' });
      el = h('div', { id: 'bv-buddy', tabindex: '0', role: 'button', 'aria-label': 'Booster Gold companion — click for a word, double-click for the Control Room', 'data-bv-fallback': '' },
        bubble, h('div', { class: 'bv-buddy__zzz', text: 'z z' }),
        h('div', { class: 'bv-buddy__sprite' }, assets.img('chibi', '', '')));
      doc.body.append(el);
      const p = pos();
      if (p) requestAnimationFrame(() => el && placeAt(p.fx * innerWidth, p.fy * innerHeight, false));
      // drag vs click
      let sx = 0, sy = 0, ox = 0, oy = 0, dragging = false, down = false, clicks = 0, clickT = 0;
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        down = true; dragging = false; sx = e.clientX; sy = e.clientY;
        const r = el.getBoundingClientRect(); ox = sx - r.left; oy = sy - r.top;
        el.setPointerCapture(e.pointerId);
      });
      el.addEventListener('pointermove', (e) => {
        if (!down) return;
        if (!dragging && Math.hypot(e.clientX - sx, e.clientY - sy) > 5) dragging = true;
        if (dragging) placeAt(e.clientX - ox, e.clientY - oy, false);
      });
      el.addEventListener('pointerup', (e) => {
        if (!down) return; down = false;
        if (dragging) { placeAt(e.clientX - ox, e.clientY - oy, true); return; }
        clicks++;
        clearTimeout(clickT);
        clickT = setTimeout(() => { if (clicks >= 2) panel.open(); else { react('is-hop'); say('poke', true); } clicks = 0; }, 240);
      });
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); react('is-hop'); say('poke', true); } });
      el.addEventListener('pointerenter', () => { if (!down) react('is-hop'); });
      for (const t of ['pointermove', 'keydown', 'scroll']) window.addEventListener(t, onActivity, { passive: true });
      window.addEventListener('resize', onResize, { passive: true });
      wake();
      const hr = new Date().getHours();
      if (hr >= 1 && hr < 5) setTimeout(() => say('late'), 2500);
    }
    const onResize = debounce(() => { const p = pos(); if (el && p) placeAt(p.fx * innerWidth, p.fy * innerHeight, false); }, 200);
    function destroy() {
      if (!el) return;
      for (const t of ['pointermove', 'keydown', 'scroll']) window.removeEventListener(t, onActivity);
      window.removeEventListener('resize', onResize);
      clearTimeout(idleT); clearTimeout(bubbleT);
      el.remove(); el = null;
    }
    function sync() {
      const want = cfg.art && cfg.buddy && assets.has('chibi') && router.page !== 'shorts';
      if (want && !el && doc.body) build();
      else if (!want) destroy();
      else if (el && !el.isConnected) doc.body.append(el);
    }
    return { sync, say, react };
  })();

  /* ------------------------------------------------------------------ *
   * 16 · QUEUE — local "lineup"
   * ------------------------------------------------------------------ */
  const queue = (() => {
    let items = store.read('queue', []);
    const save = () => { store.write('queue', items); emit('queue', items); };
    on('store:queue', (v) => { items = v || []; emit('queue', items); });
    const list = () => items;
    const has = (id) => items.some((x) => x.id === id);
    function add(it, quiet) {
      if (!it || !it.id || has(it.id)) return false;
      items = [...items, { id: it.id, title: (it.title || '').slice(0, 200), ch: (it.ch || '').slice(0, 80), added: Date.now() }];
      save();
      if (!quiet) { toast.show({ art: 'chibi', kicker: 'Lineup', title: 'Added to your lineup', body: it.title || it.id, ms: 2600 }); buddy.say('queue'); }
      return true;
    }
    function remove(id) { items = items.filter((x) => x.id !== id); save(); }
    function move(id, d) { const i = items.findIndex((x) => x.id === id); const j = i + d; if (i < 0 || j < 0 || j >= items.length) return; const a = [...items];[a[i], a[j]] = [a[j], a[i]]; items = a; save(); }
    function clear() { items = []; save(); }
    function playNext() {
      const cur = router.page === 'watch' ? new URLSearchParams(location.search).get('v') : null;
      let next = items.find((x) => x.id !== cur);
      if (cur) items = items.filter((x) => x.id !== cur);
      if (!next) { save(); toast.show({ kicker: 'Lineup', title: 'Your lineup is empty', body: 'Hover any thumbnail and press "+ Lineup" to queue it.', ms: 3200 }); return; }
      items = items.filter((x) => x.id !== next.id); save();
      go(`/watch?v=${encodeURIComponent(next.id)}`);
    }
    // hover chip
    const ITEM_SEL = 'ytd-rich-item-renderer, ytd-video-renderer, yt-lockup-view-model, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-playlist-video-renderer, ytd-playlist-panel-video-renderer';
    let chip, chipItem = null;
    function itemInfo(item) {
      const a = item.querySelector('a[href*="/watch?v="]');
      const id = a && vidFromHref(a.getAttribute('href'));
      if (!id) return null;
      const tEl = item.querySelector('#video-title, a#video-title-link, h3 [title], h3 a, h3, [class*="lockup-metadata"] a[title]');
      const title = (tEl && (tEl.getAttribute('title') || tEl.textContent) || '').trim().replace(/\s+/g, ' ');
      const cEl = item.querySelector('ytd-channel-name a, #channel-name a, #byline a, .yt-content-metadata-view-model__metadata-text a, [class*="metadata-text"] a, [class*="MetadataText"] a')
        || item.querySelector('[class*="metadata-text"], [class*="MetadataText"]');
      return { id, title, ch: (cEl && cEl.textContent || '').trim() };
    }
    function thumbOf(item) { return item.querySelector('ytd-thumbnail, yt-thumbnail-view-model, a#thumbnail, [class*="content-image"]'); }
    function hideChip() { if (chip) chip.classList.remove('is-on'); chipItem = null; }
    function showChip(item) {
      const th = thumbOf(item); const info = itemInfo(item);
      if (!th || !info) return hideChip();
      if (!chip) {
        chip = h('button', { id: 'bv-qchip', type: 'button', onclick: (e) => {
          e.preventDefault(); e.stopPropagation();
          if (!chipItem) return;
          const inf = itemInfo(chipItem); if (!inf) return;
          if (has(inf.id)) { remove(inf.id); chip.textContent = '+ Lineup'; chip.classList.remove('is-queued'); }
          else { add(inf); chip.textContent = '✓ In lineup'; chip.classList.add('is-queued'); }
        } });
        doc.body.append(chip);
      }
      const r = th.getBoundingClientRect();
      if (r.width < 120) return hideChip();
      chip.style.left = (r.left + 8) + 'px'; chip.style.top = (r.top + 8) + 'px';
      const q = has(info.id);
      chip.textContent = q ? '✓ In lineup' : '+ Lineup';
      chip.classList.toggle('is-queued', q);
      chip.classList.add('is-on');
      chipItem = item;
    }
    function onOver(e) {
      const t = e.target;
      if (!(t instanceof Element)) return;
      if (chip && chip.contains(t)) return;
      const item = t.closest(ITEM_SEL);
      if (!item || item.closest('ytd-reel-shelf-renderer, ytm-shorts-lockup-view-model, #bv-panel-root')) return hideChip();
      if (item !== chipItem) showChip(item);
    }
    function init() {
      doc.addEventListener('pointerover', onOver, { passive: true });
      window.addEventListener('scroll', hideChip, { passive: true, capture: true });
    }
    return { list, has, add, remove, move, clear, playNext, init, itemInfo, ITEM_SEL, hideChip, get chipItem() { return chipItem; } };
  })();

  /* ------------------------------------------------------------------ *
   * 17 · CHRONOMARKS — timestamped notes
   * ------------------------------------------------------------------ */
  const chrono = (() => {
    let db = store.read('marks', {});
    const save = () => { store.write('marks', db); emit('marks', db); };
    on('store:marks', (v) => { db = v || {}; emit('marks', db); });
    const forVideo = (id) => (db[id] && db[id].marks) || [];
    const count = () => Object.values(db).reduce((n, v) => n + (v.marks ? v.marks.length : 0), 0);
    function add(id, t, note, meta) {
      const rec = db[id] || { title: meta.title, ch: meta.ch, marks: [] };
      rec.title = meta.title || rec.title; rec.ch = meta.ch || rec.ch;
      rec.marks = [...rec.marks, { t: Math.round(t), note: (note || '').slice(0, 300), at: Date.now() }].sort((a, b) => a.t - b.t);
      db = { ...db, [id]: rec }; save();
    }
    function remove(id, at) {
      const rec = db[id]; if (!rec) return;
      rec.marks = rec.marks.filter((m) => m.at !== at);
      if (!rec.marks.length) { const n = { ...db }; delete n[id]; db = n; } else db = { ...db, [id]: rec };
      save();
    }
    const all = () => db;
    const replace = (v) => { db = v || {}; save(); };
    return { forVideo, count, add, remove, all, replace };
  })();

  /* ------------------------------------------------------------------ *
   * 18 · STATS — local viewing statistics
   * ------------------------------------------------------------------ */
  const stats = (() => {
    let st = store.read('stats', { days: {}, channels: {}, total: { sec: 0, videos: 0 } });
    const session = { sec: 0, videos: 0, start: Date.now() };
    const save = debounce(() => store.write('stats', st), 4000);
    function addTime(sec, ch) {
      const k = dayKey();
      const d = st.days[k] || (st.days[k] = { sec: 0, videos: 0 });
      const before = d.sec;
      d.sec += sec; st.total.sec += sec; session.sec += sec;
      if (ch) st.channels[ch] = (st.channels[ch] || 0) + sec;
      // milestone: each full hour watched today
      if (Math.floor(before / 3600) < Math.floor(d.sec / 3600)) {
        toast.show({ art: 'thumbs', kicker: 'Milestone', title: `${Math.floor(d.sec / 3600)} hour${d.sec >= 7200 ? 's' : ''} on air today`, body: 'Booster approves. Hydrate anyway.', ms: 5000 });
      }
      save();
    }
    function countVideo() {
      const k = dayKey(); const d = st.days[k] || (st.days[k] = { sec: 0, videos: 0 });
      d.videos++; st.total.videos++; session.videos++; save();
      if (d.videos === 1) toast.show({ art: 'thumbs', kicker: 'Daily broadcast', title: 'First transmission of the day', body: 'Tuning in looks good on you.', ms: 4000 });
    }
    const today = () => st.days[dayKey()] || { sec: 0, videos: 0 };
    function streak() {
      let n = 0; const d = new Date();
      for (; ; n++) { const k = dayKey(d); if (!st.days[k] || !st.days[k].videos) break; d.setDate(d.getDate() - 1); }
      return n;
    }
    function lastDays(n = 7) {
      const out = []; const d = new Date();
      for (let i = n - 1; i >= 0; i--) { const x = new Date(d); x.setDate(d.getDate() - i); const k = dayKey(x); out.push({ k, label: x.toLocaleDateString([], { weekday: 'short' }), sec: (st.days[k] || {}).sec || 0, today: i === 0 }); }
      return out;
    }
    const topChannels = (n = 6) => Object.entries(st.channels).sort((a, b) => b[1] - a[1]).slice(0, n);
    // prune days older than 400 days to bound storage
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 400);
    for (const k of Object.keys(st.days)) if (k < dayKey(cutoff)) delete st.days[k];
    const all = () => st;
    const replace = (v) => { st = v && v.days ? v : st; store.write('stats', st, true); };
    return { addTime, countVideo, today, streak, lastDays, topChannels, session, all, replace };
  })();

  /* ------------------------------------------------------------------ *
   * 19 · FEED FILTERS — blocklists & hide-watched (scoped, incremental)
   * ------------------------------------------------------------------ */
  const feed = (() => {
    let titleRules = [], channelRules = [], gen = 0;
    const compile = (txt) => txt.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const m = l.match(/^\/(.+)\/([a-z]*)$/);
      if (m) { try { return new RegExp(m[1], m[2].includes('i') ? m[2] : m[2] + 'i'); } catch { return null; } }
      const low = l.toLowerCase(); return { test: (s2) => s2.toLowerCase().includes(low) };
    }).filter(Boolean);
    function recompile() { titleRules = compile(cfg.blockTitles || ''); channelRules = compile(cfg.blockChannels || ''); gen++; }
    recompile();
    on('config', (p) => { if ('blockTitles' in p || 'blockChannels' in p || 'hideWatched' in p || !Object.keys(p).length) { recompile(); run(); } });
    function watchedPct(item) {
      const p = item.querySelector('ytd-thumbnail-overlay-resume-playback-renderer #progress, [class*="WatchedProgressBarSegment"], [class*="ResumePlaybackProgressBar"]');
      if (!p) return 0;
      const w = parseFloat(p.style.width); return isNaN(w) ? 0 : w;
    }
    function run() {
      const skipWatched = ['history', 'playlist', 'watch'].includes(router.page);
      const active = titleRules.length || channelRules.length || (cfg.hideWatched > 0 && !skipWatched);
      const items = $$('ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, #secondary yt-lockup-view-model, ytd-search yt-lockup-view-model');
      for (const item of items) {
        if (!active) { if (item.hasAttribute('data-bv-hidden')) item.removeAttribute('data-bv-hidden'); continue; }
        const info = queue.itemInfo(item);
        const sig = gen + '|' + (info ? info.id : '') + '|' + (cfg.hideWatched ? watchedPct(item) : '');
        if (item.dataset.bvSig === sig) continue;
        item.dataset.bvSig = sig;
        let hide = false;
        if (info) {
          if (titleRules.some((r) => r.test(info.title))) hide = true;
          else if (info.ch && channelRules.some((r) => r.test(info.ch))) hide = true;
          else if (cfg.hideWatched > 0 && !skipWatched && watchedPct(item) >= cfg.hideWatched) hide = true;
        }
        if (hide) item.setAttribute('data-bv-hidden', ''); else item.removeAttribute('data-bv-hidden');
      }
    }
    return { run };
  })();

  /* ------------------------------------------------------------------ *
   * 20 · WATCH PAGE — speed, quality, stats tracking, console, marks,
   *      cinema aura, floating player, queue autoplay, reactions
   * ------------------------------------------------------------------ */
  const watch = (() => {
    let vid = null, counted = false, watchedSec = 0, lastWall = 0, rateGuard = 0, appliedFor = '', theaterFor = '';
    let consoleEl, marksWrap, noteInput, floatIO, floatTarget, floatDismissed = '', floatX;
    let ambT = 0, ambCanvas;
    const player = () => $('#movie_player');
    const video = () => $('#movie_player video.html5-main-video, #movie_player video');
    const isAd = () => { const p = player(); return !!(p && p.classList.contains('ad-showing')); };
    const currentId = () => (router.page === 'watch' ? new URLSearchParams(location.search).get('v') : null);
    let metaCache = null, metaAt = 0;
    function meta() {
      if (metaCache && metaCache.id === currentId() && performance.now() - metaAt < 5000) return metaCache;
      metaAt = performance.now();
      metaCache = { id: currentId(), ...readMeta() };
      return metaCache;
    }
    function readMeta() {
      const tEl = $('ytd-watch-metadata #title h1, ytd-watch-metadata h1, h1.ytd-watch-metadata');
      const cEl = $('ytd-watch-metadata ytd-channel-name a, #owner ytd-channel-name a, ytd-video-owner-renderer #channel-name a');
      return { title: (tEl && tEl.textContent || doc.title.replace(/ - YouTube$/, '')).trim(), ch: (cEl && cEl.textContent || '').trim() };
    }
    function applyPrefs() {
      const id = currentId(); const v = video(); const p = player();
      if (!id || !v || isAd()) return;
      if (appliedFor === id) return;
      appliedFor = id;
      if (cfg.rememberSpeed && cfg.speed && Math.abs(v.playbackRate - cfg.speed) > .01) {
        rateGuard = Date.now();
        if (p && typeof p.setPlaybackRate === 'function') p.setPlaybackRate(cfg.speed); else v.playbackRate = cfg.speed;
      }
      if (cfg.quality !== 'auto' && p && typeof p.setPlaybackQualityRange === 'function') {
        try { p.setPlaybackQualityRange(cfg.quality, cfg.quality); } catch { }
      }
      if (cfg.autoTheater && theaterFor !== id) {
        theaterFor = id;
        const flexy = $('ytd-watch-flexy');
        if (flexy && !flexy.hasAttribute('theater')) { const b = $('.ytp-size-button'); b && b.click(); }
      }
    }
    function setSpeed(r) {
      r = clamp(Math.round(r * 100) / 100, 0.25, 4);
      const p = player(), v = video();
      rateGuard = Date.now();
      if (p && typeof p.setPlaybackRate === 'function' && [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].includes(r)) p.setPlaybackRate(r);
      else if (v) v.playbackRate = r;
      if (cfg.rememberSpeed) setCfg({ speed: r }, { silent: true });
      toast.show({ kicker: 'Playback', title: `Speed ${r}×`, ms: 1200 });
      renderConsole();
    }
    // --- media events, captured once at document level (media events don't bubble but do capture) ---
    function onMedia(e) {
      const v = e.target;
      if (!(v instanceof HTMLVideoElement) || !v.closest('#movie_player, #shorts-player')) return;
      if (isAd()) return;
      switch (e.type) {
        case 'loadedmetadata': case 'loadeddata': case 'playing':
          applyPrefs(); renderMarksOnBar(); env.setBlocked(cfg.envPauseOnPlay && !v.paused && router.page === 'watch');
          if (e.type === 'playing') { lastWall = performance.now(); ambient(); }
          break;
        case 'pause': env.setBlocked(false); lastWall = 0; break;
        case 'timeupdate': {
          if (v.paused) return;
          const now = performance.now();
          if (lastWall) {
            const dt = Math.min((now - lastWall) / 1000, 1.5);
            const m = meta();
            stats.addTime(dt, m.ch);
            watchedSec += dt;
            if (!counted && (watchedSec >= 30 || (v.duration && watchedSec >= v.duration * .5))) { counted = true; stats.countVideo(); }
          }
          lastWall = now;
          break;
        }
        case 'ratechange':
          if (Date.now() - rateGuard > 600 && cfg.rememberSpeed && router.page === 'watch') setCfg({ speed: v.playbackRate }, { silent: true });
          renderConsole();
          break;
        case 'ended':
          env.setBlocked(false);
          if (router.page !== 'watch') return;
          buddy.say('end'); buddy.react('is-spin');
          if (cfg.queueAutoplay && queue.list().some((x) => x.id !== currentId())) startQueueCountdown();
          break;
        case 'durationchange': renderMarksOnBar(); break;
      }
    }
    function startQueueCountdown() {
      const next = queue.list().find((x) => x.id !== currentId());
      if (!next) return;
      let n = 4;
      const t = toast.show({ art: 'thumbs', kicker: 'Up next in your lineup', title: next.title || next.id, body: `Rolling in ${n}s…`, ms: 0,
        actions: [{ label: 'Play now', gold: true, run: () => { clearInterval(iv); queue.playNext(); } }, { label: 'Cancel', run: () => clearInterval(iv) }] });
      // pause YouTube's own autoplay from racing us
      const v = video(); v && v.pause && v.pause();
      const iv = setInterval(() => {
        n--;
        const b = t && t.querySelector('.bv-toast__body'); if (b) b.textContent = `Rolling in ${n}s…`;
        if (n <= 0) { clearInterval(iv); t && t.close(); queue.playNext(); }
      }, 1000);
      const off = on('page', () => { clearInterval(iv); off(); t && t.close(); });
    }
    // --- console under the player ---
    function buildConsole() {
      marksWrap = h('div', { class: 'bv-console__marks' });
      const toggles = [
        ['cinema', 'Cinema'], ['focus', 'Focus'], ['float', 'Float'],
      ];
      consoleEl = h('div', { id: 'bv-console', role: 'toolbar', 'aria-label': 'BOOSTERVISION broadcast console' },
        h('span', { class: 'bv-console__label' }, glint(), 'Chronomarks'),
        h('button', { class: 'bv-btn bv-btn--sm bv-btn--gold', type: 'button', title: `Mark this moment (${keyLabel(cfg.keys.mark)})`, onclick: () => promptMark() }, '◆ Mark'),
        marksWrap,
        h('div', { class: 'bv-console__tools' },
          h('button', { class: 'bv-btn bv-btn--sm', type: 'button', 'data-k': 'queue', title: `Add to lineup (${keyLabel(cfg.keys.queue)})`, onclick: () => queueCurrent() }, '+ Lineup'),
          h('button', { class: 'bv-btn bv-btn--sm', type: 'button', 'data-k': 'speed', title: `Speed (${keyLabel(cfg.keys.slower)} / ${keyLabel(cfg.keys.faster)})`, onclick: () => setSpeed(((video() && video().playbackRate) || 1) >= 2 ? 1 : ((video() && video().playbackRate) || 1) + .25) }, '1×'),
          ...toggles.map(([k, l]) => h('button', { class: 'bv-btn bv-btn--sm bv-toggle-chip', type: 'button', 'data-k': k, 'aria-pressed': String(!!cfg[k]), onclick: () => setCfg({ [k]: !cfg[k] }) }, l))));
    }
    function renderConsole() {
      if (!consoleEl) return;
      const id = currentId(); const v = video();
      marksWrap.textContent = '';
      const ms = id ? chrono.forVideo(id) : [];
      if (!ms.length && !noteInput) marksWrap.append(h('span', { style: 'opacity:.6;letter-spacing:.06em', text: 'No marks yet — pin a moment with a note.' }));
      for (const m of ms) {
        marksWrap.append(h('button', { class: 'bv-mark', type: 'button', title: m.note || 'Jump to ' + fmtTime(m.t), onclick: (e) => {
          if (e.target.classList.contains('bv-mark__x')) { chrono.remove(id, m.at); return; }
          const vv = video(); if (vv) { vv.currentTime = m.t; vv.play && vv.play(); }
        } }, h('b', { text: fmtTime(m.t) }), m.note ? ' ' + m.note : '', h('span', { class: 'bv-mark__x', title: 'Delete', text: '×' })));
      }
      if (noteInput) marksWrap.append(noteInput);
      const sp = consoleEl.querySelector('[data-k="speed"]'); if (sp) sp.textContent = ((v && v.playbackRate) || 1) + '×';
      const qb = consoleEl.querySelector('[data-k="queue"]'); if (qb) qb.textContent = id && queue.has(id) ? '✓ In lineup' : '+ Lineup';
      for (const k of ['cinema', 'focus', 'float']) { const b = consoleEl.querySelector(`[data-k="${k}"]`); if (b) b.setAttribute('aria-pressed', String(!!cfg[k])); }
    }
    function promptMark() {
      const id = currentId(); const v = video();
      if (!id || !v) return;
      if (!consoleEl || !consoleEl.isConnected) { addMark(''); return; }
      const t = v.currentTime;
      noteInput = h('input', { class: 'bv-note', type: 'text', placeholder: `Note for ${fmtTime(t)} — Enter saves, Esc cancels`, 'aria-label': 'Chronomark note' });
      noteInput.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') { const val = noteInput.value; noteInput = null; addMark(val, t); }
        else if (e.key === 'Escape') { noteInput = null; renderConsole(); }
      });
      noteInput.addEventListener('blur', () => { if (noteInput) { const val = noteInput.value; noteInput = null; addMark(val, t); } });
      renderConsole();
      noteInput.focus();
    }
    function addMark(note, t) {
      const id = currentId(); const v = video(); if (!id || !v) return;
      const time = t != null ? t : v.currentTime;
      chrono.add(id, time, note, meta());
      toast.show({ art: 'thumbs', kicker: 'Chronomark set', title: fmtTime(time) + (note ? ' · ' + note : ''), body: 'Saved locally. Find it in Control Room › Archive.', ms: 2600 });
      buddy.say('mark');
    }
    function queueCurrent() {
      const id = currentId(); if (!id) { const it = queue.chipItem && queue.itemInfo(queue.chipItem); if (it) queue.add(it); return; }
      if (queue.has(id)) queue.remove(id); else queue.add({ id, ...meta() });
      renderConsole();
    }
    function renderMarksOnBar() {
      const bar = $('#movie_player .ytp-progress-bar'); const v = video(); const id = currentId();
      if (!bar) return;
      let layer = bar.querySelector('.bv-pmarks');
      if (!cfg.progressMarks || !id || !v || !v.duration || !isFinite(v.duration)) { if (layer) layer.remove(); return; }
      if (!layer) { layer = h('div', { class: 'bv-pmarks', 'aria-hidden': 'true' }); bar.append(layer); }
      layer.textContent = '';
      for (const m of chrono.forVideo(id)) layer.append(h('div', { class: 'bv-pmark', style: `left:${clamp(m.t / v.duration * 100, 0, 100)}%` }));
    }
    // --- cinema ambient aura: sample the frame at ~0.7 Hz into a tiny canvas ---
    function ambient() {
      clearTimeout(ambT);
      if (!cfg.cinema || !cfg.ambient || router.page !== 'watch' || doc.hidden) return;
      const v = video();
      if (v && !v.paused && v.readyState >= 2) {
        try {
          ambCanvas = ambCanvas || h('canvas', { width: '8', height: '5' });
          const c = ambCanvas.getContext('2d', { willReadFrequently: true });
          c.drawImage(v, 0, 0, 8, 5);
          const d = c.getImageData(0, 0, 8, 5).data; let r = 0, g = 0, b = 0;
          for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
          const n = d.length / 4;
          root.style.setProperty('--bv-amb', `rgba(${(r / n) | 0},${(g / n) | 0},${(b / n) | 0},.55)`);
        } catch { root.style.setProperty('--bv-amb', 'rgba(255,214,56,.25)'); return; }
      }
      ambT = setTimeout(ambient, 1500);
    }
    // --- floating mini-player when the player scrolls away ---
    function setFloat(onOff) {
      if (root.classList.contains('bv-float') === onOff) return;
      root.classList.toggle('bv-float', onOff);
      if (onOff) {
        if (!floatX) {
          floatX = h('button', { id: 'bv-float-x', type: 'button', title: 'Dock player', 'aria-label': 'Dock the floating player', onclick: () => { floatDismissed = currentId(); setFloat(false); } }, '×');
          doc.body.append(floatX);
        }
        const w = cfg.floatWidth, hgt = w * 9 / 16;
        const c = cfg.floatCorner;
        const left = c === 'bl' ? 24 + w - 14 : innerWidth - 24 - 14;
        const top = c === 'tr' ? 80 - 14 : innerHeight - 24 - hgt - 14;
        floatX.style.left = left + 'px'; floatX.style.top = top + 'px';
      }
      window.dispatchEvent(new Event('resize'));
    }
    function syncFloat() {
      const want = router.page === 'watch' && cfg.float;
      const target = want && $('ytd-watch-flexy #player-container-outer');
      const flexy = $('ytd-watch-flexy');
      const realTarget = flexy && flexy.hasAttribute('theater') ? $('ytd-watch-flexy #full-bleed-container') : target;
      if (realTarget === floatTarget) return;
      if (floatIO) { floatIO.disconnect(); floatIO = null; }
      floatTarget = realTarget;
      setFloat(false);
      if (!realTarget) return;
      floatIO = new IntersectionObserver(([e]) => {
        const v = video();
        const should = !e.isIntersecting && e.boundingClientRect.bottom < 0 && v && !v.paused && v.readyState >= 2 && !doc.fullscreenElement && floatDismissed !== currentId();
        setFloat(!!should);
      }, { threshold: [0, .15] });
      floatIO.observe(realTarget);
    }
    function sync() {
      const id = currentId();
      if (router.page !== 'watch') {
        if (consoleEl) { consoleEl.remove(); }
        setFloat(false); if (floatIO) { floatIO.disconnect(); floatIO = null; floatTarget = null; }
        clearTimeout(ambT); env.setBlocked(false);
        return;
      }
      if (vid !== id) { vid = id; counted = false; watchedSec = 0; lastWall = 0; appliedFor = ''; noteInput = null; }
      applyPrefs();
      if (cfg.console) {
        const below = $('ytd-watch-flexy #below');
        if (below) {
          if (!consoleEl) buildConsole();
          if (consoleEl.parentElement !== below || below.firstElementChild !== consoleEl) below.prepend(consoleEl);
          renderConsole();
        }
      } else if (consoleEl) consoleEl.remove();
      renderMarksOnBar();
      syncFloat();
      ambient();
    }
    function init() {
      for (const t of ['loadedmetadata', 'loadeddata', 'playing', 'pause', 'timeupdate', 'ratechange', 'ended', 'durationchange']) doc.addEventListener(t, onMedia, true);
      on('marks', () => { renderConsole(); renderMarksOnBar(); });
      on('queue', renderConsole);
      on('config', (p) => { if ('cinema' in p || 'ambient' in p) ambient(); if ('float' in p || 'floatWidth' in p || 'floatCorner' in p) { floatTarget = null; syncFloat(); } renderConsole(); if ('progressMarks' in p) renderMarksOnBar(); });
      doc.addEventListener('visibilitychange', () => { if (!doc.hidden) ambient(); });
    }
    return { sync, init, setSpeed, promptMark, queueCurrent, video };
  })();

  /* ------------------------------------------------------------------ *
   * 21 · REACTIONS — likes, subscriptions, searches, errors, offline
   * ------------------------------------------------------------------ */
  const reactions = (() => {
    function onClick(e) {
      const t = e.target instanceof Element ? e.target : null; if (!t) return;
      const likeBtn = t.closest('like-button-view-model button, #segmented-like-button button, ytd-toggle-button-renderer#like-button button');
      if (likeBtn) {
        const was = likeBtn.getAttribute('aria-pressed') === 'true';
        setTimeout(() => {
          if (!was && likeBtn.getAttribute('aria-pressed') === 'true') {
            toast.show({ art: 'thumbs', kicker: 'Endorsement filed', title: 'You liked this transmission', body: 'Booster considers this a sponsorship.', ms: 3000 });
            buddy.say('like'); buddy.react('is-spin');
          }
        }, 350);
        return;
      }
      const subBtn = t.closest('ytd-subscribe-button-renderer button, yt-subscribe-button-view-model button, #subscribe-button button');
      if (subBtn) {
        const label = (subBtn.getAttribute('aria-label') || subBtn.textContent || '').trim().toLowerCase();
        if (label.startsWith('subscribe')) setTimeout(() => {
          toast.show({ art: 'thumbs', kicker: 'New sponsor secured', title: 'Subscribed', body: 'A fine addition to your network lineup.', ms: 3200 });
          buddy.say('sub');
        }, 400);
      }
    }
    function onSubmit(e) {
      const f = e.target; if (f && f.matches && f.matches('form.ytSearchboxComponentSearchForm, ytd-searchbox form, yt-searchbox form, form#search-form')) buddy.say('search');
    }
    let anomalyFor = '';
    function checkAnomalies() {
      // search with no results
      if (router.page === 'search') {
        const promo = $('ytd-search ytd-background-promo-renderer:not([hidden])');
        const host = $('ytd-search #contents');
        if (promo && host && !$('.bv-anomaly', host) && cfg.art) {
          host.prepend(h('div', { class: 'bv-anomaly', 'data-bv-fallback': '' }, assets.img('hero-alarm'),
            h('div', null, h('h4', { text: 'Temporal anomaly detected' }), h('p', { text: 'Nothing in the archive matches — not in this century, anyway. Try fewer words, or a different spelling.' }))));
        }
      }
      // playability error on watch
      if (router.page === 'watch') {
        const id = new URLSearchParams(location.search).get('v');
        const err = $('ytd-watch-flexy yt-playability-error-supported-renderers:not([hidden]) #container, ytd-watch-flexy #error-screen yt-playability-error-supported-renderers:not([hidden])');
        if (err && err.offsetHeight > 40 && anomalyFor !== id) {
          anomalyFor = id;
          toast.show({ art: 'alarm', tone: 'alarm', kicker: 'Signal lost', title: 'This transmission is unavailable', body: 'Even time travel has limits. Try another broadcast.', ms: 5000 });
        }
      }
    }
    function init() {
      doc.addEventListener('click', onClick, true);
      doc.addEventListener('submit', onSubmit, true);
      window.addEventListener('offline', () => toast.show({ art: 'alarm', tone: 'alarm', kicker: 'Signal lost', title: 'You are offline', body: 'The time stream is choppy. Reconnecting when you are back.', ms: 6000 }));
      window.addEventListener('online', () => toast.show({ art: 'thumbs', kicker: 'Signal restored', title: 'Back on air', ms: 2500 }));
      const onFs = () => root.classList.toggle('bv-fullscreen', !!(doc.fullscreenElement || doc.webkitFullscreenElement)); doc.addEventListener('fullscreenchange', onFs); doc.addEventListener('webkitfullscreenchange', onFs); onFs();
    }
    return { init, checkAnomalies };
  })();

  /* ------------------------------------------------------------------ *
   * 22 · KEYBOARD
   * ------------------------------------------------------------------ */
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  function comboFromEvent(e) {
    const parts = [];
    if (e.ctrlKey) parts.push('Ctrl'); if (e.altKey) parts.push('Alt'); if (e.shiftKey) parts.push('Shift'); if (e.metaKey) parts.push('Meta');
    parts.push(e.code); return parts.join('+');
  }
  function keyLabel(combo) {
    if (!combo) return '—';
    return combo.split('+').map((p) => {
      if (p === 'Alt') return isMac ? '⌥' : 'Alt';
      if (p === 'Meta') return isMac ? '⌘' : 'Win';
      if (p === 'Ctrl') return isMac ? '⌃' : 'Ctrl';
      if (p === 'Shift') return isMac ? '⇧' : 'Shift';
      return p.replace(/^Key/, '').replace(/^Digit/, '').replace('Period', '.').replace('Comma', ',').replace('Slash', '/').replace('Backquote', '`');
    }).join(isMac ? '' : '+');
  }
  const ACTIONS = {
    panel: { label: 'Open / close Control Room', run: () => panel.toggle() },
    palette: { label: 'Command palette', run: () => palette.toggle() },
    mark: { label: 'Chronomark this moment (with note)', run: () => watch.promptMark() },
    queue: { label: 'Add current / hovered video to lineup', run: () => watch.queueCurrent() },
    next: { label: 'Play next in lineup', run: () => queue.playNext() },
    cinema: { label: 'Toggle cinema mode', run: () => setCfg({ cinema: !cfg.cinema }) },
    focus: { label: 'Toggle focus mode', run: () => setCfg({ focus: !cfg.focus }) },
    float: { label: 'Toggle floating player', run: () => setCfg({ float: !cfg.float }) },
    art: { label: 'Show / hide character art', run: () => setCfg({ art: !cfg.art }) },
    faster: { label: 'Speed +0.25×', run: () => { const v = watch.video(); v && watch.setSpeed(v.playbackRate + .25); } },
    slower: { label: 'Speed −0.25×', run: () => { const v = watch.video(); v && watch.setSpeed(v.playbackRate - .25); } },
  };
  let keyCapture = null; // used by the rebinding UI
  function onKey(e) {
    if (keyCapture) { keyCapture(e); return; }
    if (e.repeat && !['faster', 'slower'].some((k) => cfg.keys[k] === comboFromEvent(e))) return;
    if (isTyping(e.target) && !e.altKey && !e.ctrlKey && !e.metaKey) return;
    const combo = comboFromEvent(e);
    for (const [k, c] of Object.entries(cfg.keys)) {
      if (c && c === combo && ACTIONS[k]) { e.preventDefault(); e.stopPropagation(); ACTIONS[k].run(); return; }
    }
    if (e.key === 'Escape') { if (palette.isOpen()) palette.close(); else if (panel.isOpen()) panel.close(); }
  }

  /* ------------------------------------------------------------------ *
   * 23 · CONTROL ROOM (settings panel; GLINT is its host)
   * ------------------------------------------------------------------ */
  const GLINT_LINES = [
    'GLINT online. All systems gleaming.',
    'Diagnostics nominal. Ego levels: elevated, as usual.',
    'Preferences are stored locally on this device only.',
    'Tip: every setting applies instantly. No reload required.',
    'Reminder: he will claim credit for your settings.',
  ];
  const panel = (() => {
    let rootEl, statusEl, tabs = {}, panes = {}, current = 'look', lastFocus;
    const isOpen = () => !!rootEl && rootEl.classList.contains('is-open');
    function status(msg) { if (statusEl) statusEl.textContent = msg; }
    // --- control factories ---
    const row = (label, hint, control) => h('div', { class: 'bv-row' }, h('div', { class: 'bv-row__text' }, h('div', { class: 'bv-row__label', text: label }), hint ? h('div', { class: 'bv-row__hint', text: hint }) : null), control);
    function sw(key, label, hint) {
      const b = h('button', { class: 'bv-switch', role: 'switch', type: 'button', 'aria-checked': String(!!cfg[key]), 'aria-label': label });
      b.addEventListener('click', () => { setCfg({ [key]: !cfg[key] }); b.setAttribute('aria-checked', String(!!cfg[key])); status(`${label}: ${cfg[key] ? 'on' : 'off'}.`); });
      on('config', () => b.setAttribute('aria-checked', String(!!cfg[key])));
      return row(label, hint, b);
    }
    function seg(key, label, opts, hint) {
      const wrap = h('div', { class: 'bv-seg', role: 'group', 'aria-label': label });
      const paint = () => { for (const b of wrap.children) b.setAttribute('aria-pressed', String(String(cfg[key]) === b.dataset.v)); };
      for (const [v, l] of opts) wrap.append(h('button', { type: 'button', dataset: { v: String(v) }, text: l, onclick: () => { setCfg({ [key]: typeof DEFAULTS[key] === 'number' ? +v : v }); paint(); status(`${label}: ${l}.`); } }));
      paint(); on('config', paint);
      return row(label, hint, wrap);
    }
    function range(key, label, min, max, step, fmt = (v) => v, hint) {
      const val = h('span', { class: 'bv-range-val', text: fmt(cfg[key]) });
      const inp = h('input', { class: 'bv-range', type: 'range', min, max, step, value: cfg[key], 'aria-label': label });
      inp.addEventListener('input', () => { val.textContent = fmt(+inp.value); setCfg({ [key]: +inp.value }, { silent: true }); });
      inp.addEventListener('change', () => emit('config:user', { [key]: +inp.value }));
      return row(label, hint, h('div', { style: 'display:flex;align-items:center;gap:10px' }, inp, val));
    }
    function select(key, label, opts, hint) {
      const sel = h('select', { class: 'bv-select', 'aria-label': label }, opts.map(([v, l]) => h('option', { value: v, text: l })));
      sel.value = cfg[key];
      sel.addEventListener('change', () => setCfg({ [key]: sel.value }));
      return row(label, hint, sel);
    }
    function textarea(key, label, hint, placeholder) {
      const ta = h('textarea', { class: 'bv-textarea', placeholder, 'aria-label': label, spellcheck: 'false' });
      ta.value = cfg[key] || '';
      ta.addEventListener('input', debounce(() => setCfg({ [key]: ta.value }), 500));
      ta.addEventListener('keydown', (e) => e.stopPropagation());
      return h('div', { style: 'padding:8px 0' }, h('div', { class: 'bv-row__label', text: label }), h('div', { class: 'bv-row__hint', style: 'margin-bottom:8px', text: hint }), ta);
    }
    // --- panes ---
    function paneLook() {
      const sw2 = h('div', { class: 'bv-swatches' });
      const paintSw = () => { for (const b of sw2.children) b.setAttribute('aria-pressed', String(!cfg.accent && cfg.preset === b.dataset.p)); };
      for (const [k, p] of Object.entries(PRESETS)) {
        sw2.append(h('button', { class: 'bv-swatch', type: 'button', dataset: { p: k }, onclick: () => { setCfg({ preset: k, accent: '' }); paintSw(); status(`${p.name} applied.`); } },
          h('i', { style: `background:linear-gradient(160deg, ${p.accent}, ${p.gold} 50%, ${p.cobalt})` }), p.name));
      }
      paintSw(); on('config', paintSw);
      const color = h('input', { class: 'bv-color', type: 'color', value: cfg.accent || '#FFD638', 'aria-label': 'Custom accent colour' });
      color.addEventListener('input', debounce(() => setCfg({ accent: color.value }), 120));
      const gallery = h('div', { class: 'bv-gallery' });
      const poses = [['auto', 'Rotate'], ...Object.entries(POSES).filter(([k]) => k !== 'hero-alarm').map(([k, p]) => [k, p.label])];
      const paintG = () => { for (const b of gallery.children) b.setAttribute('aria-pressed', String(cfg.heroPose === b.dataset.p)); };
      for (const [k, l] of poses) {
        gallery.append(h('button', { type: 'button', dataset: { p: k }, 'aria-label': `Host pose: ${l}`, onclick: () => { setCfg({ heroPose: k }); paintG(); status(`Host pose: ${l}.`); } },
          k === 'auto' ? insignia({}) : assets.img(k), h('span', { text: l })));
      }
      paintG();
      return [
        h('h3', { text: 'Network livery' }), sw2,
        row('Custom accent', 'Overrides the preset with your own metal. Clear to return to the preset.', h('div', { style: 'display:flex;gap:8px;align-items:center' }, color, h('button', { class: 'bv-btn bv-btn--sm', type: 'button', onclick: () => setCfg({ accent: '' }) }, 'Clear'))),
        h('h3', { text: 'Host & characters' }),
        sw('art', 'Character illustrations', 'Master switch for every appearance of Booster Gold.'),
        sw('artHero', 'Broadcast deck host', 'The layered hero on the home page.'),
        sw('artCameos', 'Page cameos', 'Contextual poses in empty side gutters (search, subscriptions, channels…).'),
        sw('artToasts', 'Achievement art', 'Thumbs-up / anomaly portraits in notifications.'),
        sw('buddy', 'Chibi companion', 'Draggable desk buddy. Double-click it to open this room.'),
        sw('buddyQuips', 'Companion chatter', 'Speech bubbles on searches, likes, completions and settings.'),
        seg('heroSize', 'Broadcast deck', [['full', 'Full'], ['compact', 'Compact'], ['off', 'Off']]),
        h('div', { class: 'bv-row__label', style: 'margin:14px 0 8px', text: 'Host pose' }), gallery,
        h('h3', { text: 'Atmosphere & motion' }),
        seg('motion', 'Motion', [['auto', 'System'], ['full', 'Full'], ['reduced', 'Reduced'], ['off', 'Off']], 'System follows your OS reduced-motion preference.'),
        sw('env', 'Temporal corridor background', 'Animated canvas: drifting insignia, light streaks, receding grid.'),
        range('envIntensity', 'Environment intensity', .1, 1, .05, (v) => Math.round(v * 100) + '%'),
        sw('envPauseOnPlay', 'Pause environment during playback', 'Saves CPU/GPU while a video plays.'),
        range('grain', 'Film grain', 0, .2, .01, (v) => Math.round(v * 500) + '%'),
        range('halftone', 'Halftone texture', 0, .2, .01, (v) => Math.round(v * 500) + '%'),
        sw('boot', 'Transmission intro', 'Insignia assembly once per browser session. Never blocks the page; any input skips.'),
        sw('transitions', 'Time-jump transitions', 'A brief beam sweep between pages.'),
      ];
    }
    function paneFeed() {
      return [
        h('h3', { text: 'Layout' }),
        seg('cols', 'Grid columns', [[0, 'Auto'], [3, '3'], [4, '4'], [5, '5'], [6, '6'], [7, '7']], 'Home & subscriptions grid density.'),
        range('thumbScale', 'Thumbnail hover lift', 1, 1.08, .005, (v) => '+' + Math.round((v - 1) * 1000) / 10 + '%'),
        sw('hideChips', 'Hide topic chips on Home'),
        sw('hideGuideExtras', 'Trim sidebar', 'Hides “Explore”, “More from YouTube” and footer sections.'),
        h('h3', { text: 'Filter the broadcast' }),
        sw('hideShorts', 'Hide Shorts', 'Shelves, sidebar entry, search results and chips.'),
        sw('hideSections', 'Hide shelves', 'Removes all horizontal shelves on Home (news, posts, Shorts, “Explore more”).'),
        sw('hideMixes', 'Hide Mixes / radio playlists'),
        sw('hideLive', 'Hide live streams in feeds'),
        sw('hidePromos', 'Hide promoted tiles & banners', 'Sponsored feed tiles, merch shelves, masthead banners.'),
        range('hideWatched', 'Hide watched videos', 0, 100, 5, (v) => (v ? '≥' + v + '%' : 'Off'), 'Hides items you have watched past this point (not on History/playlists).'),
        textarea('blockTitles', 'Title blocklist', 'One phrase per line, or /regex/. Matching videos vanish from feeds.', 'reaction\n/\\bunboxing\\b/'),
        textarea('blockChannels', 'Channel blocklist', 'One channel name (or part) per line.', 'Some Channel'),
      ];
    }
    function paneView() {
      return [
        h('h3', { text: 'Playback' }),
        sw('rememberSpeed', 'Remember playback speed', 'Applies your last speed to every new video.'),
        range('speed', 'Default speed', .25, 3, .25, (v) => v + '×'),
        select('quality', 'Preferred quality', [['auto', 'Auto'], ['hd2160', '2160p'], ['hd1440', '1440p'], ['hd1080', '1080p'], ['hd720', '720p'], ['large', '480p'], ['medium', '360p']], 'Requested from the player when a video loads.'),
        sw('autoTheater', 'Open videos in theater mode'),
        h('h3', { text: 'Cinema & focus' }),
        sw('cinema', 'Cinema mode', `Dims the room, aura glows from the picture. (${keyLabel(cfg.keys.cinema)})`),
        range('cinemaDim', 'Surroundings visibility', .03, .6, .01, (v) => Math.round(v * 100) + '%', 'Hovering any dimmed area brings it back.'),
        sw('ambient', 'Ambient aura', 'Samples the frame colour every 1.5s (only in cinema mode).'),
        sw('focus', 'Focus mode', `No recommendations, comments or end screens. (${keyLabel(cfg.keys.focus)})`),
        sw('hideEndcards', 'Hide end-screen cards'),
        sw('hideComments', 'Hide comments'),
        sw('hideRelated', 'Hide related videos'),
        h('h3', { text: 'Floating player' }),
        sw('float', 'Float when scrolled away', 'The player docks into a corner while you read comments.'),
        range('floatWidth', 'Floating width', 280, 720, 20, (v) => v + 'px'),
        seg('floatCorner', 'Corner', [['br', '↘'], ['bl', '↙'], ['tr', '↗']]),
        h('h3', { text: 'Broadcast console' }),
        sw('console', 'Console under the player', 'Chronomarks, lineup, speed and mode toggles.'),
        sw('progressMarks', 'Chronomarks on the seek bar'),
        sw('queueAutoplay', 'Lineup autoplay', 'When a video ends, roll the next one from your lineup.'),
      ];
    }
    function paneArchive() {
      const box = h('div');
      const render = () => {
        box.textContent = '';
        const q = queue.list();
        box.append(h('h3', { text: `Lineup · ${q.length}` }));
        if (!q.length) box.append(h('div', { class: 'bv-empty' }, assets.has('chibi') ? assets.img('chibi') : null, 'Hover any thumbnail and press “+ Lineup”.'));
        else {
          box.append(h('div', { style: 'display:flex;gap:8px;margin-bottom:10px' },
            h('button', { class: 'bv-btn bv-btn--sm bv-btn--gold', type: 'button', onclick: () => queue.playNext() }, '▶ Play lineup'),
            h('button', { class: 'bv-btn bv-btn--sm', type: 'button', onclick: () => { if (confirm('Clear your whole lineup?')) queue.clear(); } }, 'Clear')));
          box.append(h('div', { class: 'bv-list' }, q.map((it, i) => h('div', { class: 'bv-item' },
            h('img', { src: thumbUrl(it.id), alt: '', loading: 'lazy' }),
            h('div', null, h('div', { class: 'bv-item__t', text: it.title || it.id }), h('div', { class: 'bv-item__s', text: `${i + 1}. ${it.ch || ''}` })),
            h('div', { class: 'bv-item__a' },
              h('button', { class: 'bv-icon-btn', type: 'button', title: 'Play', 'aria-label': 'Play', onclick: () => { queue.remove(it.id); go('/watch?v=' + encodeURIComponent(it.id)); } }, '▶'),
              h('button', { class: 'bv-icon-btn', type: 'button', title: 'Move up', 'aria-label': 'Move up', onclick: () => queue.move(it.id, -1) }, '↑'),
              h('button', { class: 'bv-icon-btn', type: 'button', title: 'Move down', 'aria-label': 'Move down', onclick: () => queue.move(it.id, 1) }, '↓'),
              h('button', { class: 'bv-icon-btn', type: 'button', title: 'Remove', 'aria-label': 'Remove', onclick: () => queue.remove(it.id) }, '×'))))));
        }
        const marks = Object.entries(chrono.all()).sort((a, b) => Math.max(...b[1].marks.map((m) => m.at)) - Math.max(...a[1].marks.map((m) => m.at)));
        box.append(h('h3', { text: `Chronomarks · ${chrono.count()}` }));
        const filter = h('input', { class: 'bv-input', type: 'search', placeholder: 'Filter notes and titles…', style: 'width:100%;margin-bottom:10px', 'aria-label': 'Filter chronomarks' });
        const list = h('div', { class: 'bv-list' });
        const paint = () => {
          list.textContent = '';
          const f = filter.value.trim().toLowerCase();
          let n = 0;
          for (const [id, rec] of marks) {
            const ms = rec.marks.filter((m) => !f || (rec.title || '').toLowerCase().includes(f) || (m.note || '').toLowerCase().includes(f));
            if (!ms.length) continue; n++;
            list.append(h('div', { class: 'bv-item' },
              h('img', { src: thumbUrl(id), alt: '', loading: 'lazy' }),
              h('div', null, h('div', { class: 'bv-item__t', text: rec.title || id }),
                h('div', { style: 'display:flex;flex-wrap:wrap;gap:4px;margin-top:6px' }, ms.map((m) => h('a', { class: 'bv-mark', href: `/watch?v=${encodeURIComponent(id)}&t=${m.t}s`, title: m.note || '' }, h('b', { text: fmtTime(m.t) }), m.note ? ' ' + m.note : '')))),
              h('div', { class: 'bv-item__a' }, h('button', { class: 'bv-icon-btn', type: 'button', title: 'Delete all marks for this video', 'aria-label': 'Delete marks', onclick: () => { if (confirm('Delete all chronomarks for this video?')) rec.marks.slice().forEach((m) => chrono.remove(id, m.at)); } }, '×'))));
          }
          if (!n) list.append(h('div', { class: 'bv-empty', text: f ? 'No marks match.' : `Press ${keyLabel(cfg.keys.mark)} on any video to pin a moment with a note.` }));
        };
        filter.addEventListener('input', paint);
        filter.addEventListener('keydown', (e) => e.stopPropagation());
        paint();
        box.append(filter, list);
      };
      render();
      on('queue', () => current === 'archive' && render());
      on('marks', () => current === 'archive' && render());
      box.render = render;
      return [box];
    }
    function paneStats() {
      const box = h('div');
      const render = () => {
        box.textContent = '';
        const t = stats.today(), sess = stats.session, all = stats.all();
        box.append(h('h3', { text: 'On air' }),
          h('div', { class: 'bv-kpis' },
            h('div', { class: 'bv-kpi' }, h('b', { text: fmtDur(t.sec) }), h('span', { text: 'Today' })),
            h('div', { class: 'bv-kpi' }, h('b', { text: fmtDur(sess.sec) }), h('span', { text: 'This session' })),
            h('div', { class: 'bv-kpi' }, h('b', { text: fmtDur(all.total.sec) }), h('span', { text: 'All time' })),
            h('div', { class: 'bv-kpi' }, h('b', { text: String(t.videos) }), h('span', { text: 'Videos today' })),
            h('div', { class: 'bv-kpi' }, h('b', { text: String(all.total.videos) }), h('span', { text: 'Videos all time' })),
            h('div', { class: 'bv-kpi' }, h('b', { text: stats.streak() + 'd' }), h('span', { text: 'Daily streak' }))));
        const days = stats.lastDays(7); const mx = Math.max(60, ...days.map((d) => d.sec));
        box.append(h('h3', { text: 'Last seven days' }),
          h('div', { class: 'bv-bars', role: 'img', 'aria-label': 'Watch time, last seven days: ' + days.map((d) => `${d.label} ${fmtDur(d.sec)}`).join(', ') },
            days.map((d) => h('div', { class: `bv-bars__col ${d.today ? 'is-today' : ''}`, title: `${d.label}: ${fmtDur(d.sec)}` },
              h('div', { class: 'bv-bars__bar', style: `height:${(d.sec / mx * 100).toFixed(1)}%` }), h('div', { class: 'bv-bars__lbl', text: d.label })))));
        const top = stats.topChannels(6);
        box.append(h('h3', { text: 'Most-watched channels' }));
        if (!top.length) box.append(h('div', { class: 'bv-empty', text: 'Watch something — the ratings department is waiting.' }));
        else { const m2 = top[0][1]; box.append(...top.map(([n, sec]) => h('div', { class: 'bv-hbar' }, h('span', { class: 'bv-hbar__name', text: n }), h('div', { class: 'bv-hbar__track' }, h('div', { class: 'bv-hbar__fill', style: `width:${(sec / m2 * 100).toFixed(1)}%` })), h('span', { class: 'bv-hbar__v', text: fmtDur(sec) })))); }
        box.append(h('p', { class: 'bv-help', style: 'margin-top:14px', text: 'Counted locally from actual playback time (ads excluded). Nothing leaves this browser.' }));
      };
      render();
      box.render = render;
      return [box];
    }
    function paneKeys() {
      const tbody = h('tbody');
      const render = () => {
        tbody.textContent = '';
        for (const [k, a] of Object.entries(ACTIONS)) {
          const kb = h('button', { class: 'bv-kbd', type: 'button', title: 'Click, then press a new shortcut (Esc cancels, Backspace clears)', text: keyLabel(cfg.keys[k]) });
          kb.addEventListener('click', () => {
            kb.classList.add('is-listening'); kb.textContent = 'Press keys…';
            keyCapture = (e) => {
              if (['Alt', 'Control', 'Shift', 'Meta'].includes(e.key)) return;
              e.preventDefault(); e.stopPropagation();
              keyCapture = null;
              if (e.key === 'Escape') { render(); return; }
              const combo = e.key === 'Backspace' ? '' : comboFromEvent(e);
              if (combo && !/(Alt|Ctrl|Meta)\+/.test(combo)) { status('Use a combination with Alt, Ctrl or ⌘ so it never collides with YouTube’s own keys.'); render(); return; }
              setCfg({ keys: { ...cfg.keys, [k]: combo } });
              status(`${a.label} → ${keyLabel(combo)}`); render();
            };
          });
          tbody.append(h('tr', null, h('td', { text: a.label }), h('td', null, kb)));
        }
      };
      render();
      return [h('h3', { text: 'Shortcuts' }), h('p', { class: 'bv-help', text: 'Click a key to rebind. All shortcuts use a modifier so YouTube’s single-key controls (K, J, L, F, M…) keep working.' }),
        h('table', { class: 'bv-keys' }, tbody),
        h('div', { style: 'margin-top:12px' }, h('button', { class: 'bv-btn bv-btn--sm', type: 'button', onclick: () => { setCfg({ keys: { ...DEFAULT_KEYS } }); render(); } }, 'Restore defaults'))];
    }
    function paneAbout() {
      const file = h('input', { type: 'file', accept: 'application/json', hidden: true });
      file.addEventListener('change', async () => {
        const f = file.files && file.files[0]; if (!f) return;
        try {
          const data = JSON.parse(await f.text());
          if (!data || data.app !== 'boostervision') throw new Error('Not a BOOSTERVISION backup');
          if (data.config) { cfg = Object.assign({}, DEFAULTS, data.config); cfg.keys = Object.assign({}, DEFAULT_KEYS, cfg.keys || {}); store.write('config', cfg, true); applyConfig(); emit('config', {}); emit('config:user', { heroSize: cfg.heroSize }); }
          if (Array.isArray(data.queue)) { queue.clear(); data.queue.forEach((q) => queue.add(q, true)); }
          if (data.marks) chrono.replace(data.marks);
          if (data.stats) stats.replace(data.stats);
          status('Backup restored. Welcome back, legend.');
        } catch (e) { status('Import failed: ' + e.message); }
        file.value = '';
      });
      const credit = (name, txt) => h('div', { class: 'bv-credit' }, assets.has(name) ? assets.img(name) : null, h('div', null, txt));
      return [
        h('h3', { text: 'BOOSTERVISION ' + VERSION }),
        h('p', { class: 'bv-help', text: 'A 25th-century broadcast network for your personal YouTube. All preferences, lineup, chronomarks and statistics live in this browser’s local storage for youtube.com — no accounts, no tokens, no servers.' }),
        h('h3', { text: 'Your data' }),
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
          h('button', { class: 'bv-btn bv-btn--sm bv-btn--gold', type: 'button', onclick: exportData }, 'Export backup'),
          h('button', { class: 'bv-btn bv-btn--sm', type: 'button', onclick: () => file.click() }, 'Import backup'), file,
          h('button', { class: 'bv-btn bv-btn--sm', type: 'button', onclick: () => { if (confirm('Reset all BOOSTERVISION settings to defaults? (Lineup, marks and stats are kept.)')) { setCfg({ ...DEFAULTS, keys: { ...DEFAULT_KEYS } }); status('Factory settings restored.'); } } }, 'Reset settings')),
        h('h3', { text: 'Asset host' }),
        h('p', { class: 'bv-help', text: 'Optional. Leave empty to use the artwork embedded in the script. Set a URL ending in “/” that serves the files from assets/extracted (e.g. your own GitHub Pages) to load artwork from there instead.' }),
        (() => { const i = h('input', { class: 'bv-input', type: 'url', placeholder: 'https://example.github.io/boostervision/assets/', value: cfg.assetBase, style: 'width:100%' }); i.addEventListener('change', () => { setCfg({ assetBase: i.value.trim() }); status('Asset host saved — reload the page to apply.'); }); i.addEventListener('keydown', (e) => e.stopPropagation()); return i; })(),
        h('h3', { text: 'Credits' }),
        h('div', { class: 'bv-credits' },
          credit('credit-modelsheet', h('span', null, h('b', { text: 'Character model sheet' }), ' — the three poses (arms crossed, full figure, self-promotion) are extracted from the supplied sheet; its artist’s signature stamp is shown here.')),
          credit('credit-chibi', h('span', null, h('b', { text: 'Chibi companion' }), ' — illustration by gomooink (artist mark preserved on the art and shown here).')),
          h('div', { class: 'bv-credit' }, h('div', null, h('b', { text: 'Comic illustrations' }), ' — the thumbs-up portrait and the “anomaly” pose come from DC Comics artwork supplied by the user. Booster Gold and his insignia are trademarks of DC. This is a personal, non-commercial fan customization.')),
          h('div', { class: 'bv-credit' }, glint('bv-panel__glint'), h('div', null, h('b', { text: 'GLINT' }), ' — the Control Room’s assistant drone is an original design made for BOOSTERVISION.'))),
      ];
    }
    function exportData() {
      const data = { app: 'boostervision', version: VERSION, exported: new Date().toISOString(), config: cfg, queue: queue.list(), marks: chrono.all(), stats: stats.all() };
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = h('a', { href: url, download: `boostervision-backup-${dayKey()}.json` });
      doc.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      status('Backup exported.');
    }
    const TABS = [['look', 'Look', ICONS.look, paneLook], ['feed', 'Feed', ICONS.feed, paneFeed], ['view', 'Viewing', ICONS.view, paneView], ['archive', 'Archive', ICONS.archive, paneArchive], ['stats', 'Ratings', ICONS.stats, paneStats], ['keys', 'Keys', ICONS.keys, paneKeys], ['about', 'About', ICONS.about, paneAbout]];
    function selectTab(id) {
      current = id;
      for (const [k, t] of Object.entries(tabs)) { t.setAttribute('aria-selected', String(k === id)); t.tabIndex = k === id ? 0 : -1; }
      for (const [k, p] of Object.entries(panes)) p.hidden = k !== id;
      if (!panes[id].dataset.built) { const def = TABS.find((t) => t[0] === id); append(panes[id], def[3]()); panes[id].dataset.built = '1'; }
      else for (const c of panes[id].children) if (typeof c.render === 'function') c.render();
    }
    function build() {
      statusEl = h('div', { class: 'bv-panel__status', 'aria-live': 'polite', text: pick(GLINT_LINES) });
      const tabBar = h('div', { class: 'bv-tabs', role: 'tablist', 'aria-orientation': 'vertical', 'aria-label': 'Control Room sections' });
      const body = h('div', { style: 'position:relative;overflow:hidden;display:grid' });
      for (const [id, label, icon] of TABS) {
        const t = h('button', { class: 'bv-tab', role: 'tab', type: 'button', id: 'bv-tab-' + id, 'aria-controls': 'bv-pane-' + id, onclick: () => selectTab(id) }, icon(), label);
        tabs[id] = t; tabBar.append(t);
        const p = h('div', { class: 'bv-pane', role: 'tabpanel', id: 'bv-pane-' + id, 'aria-labelledby': 'bv-tab-' + id, hidden: true });
        panes[id] = p; body.append(p);
      }
      tabBar.addEventListener('keydown', (e) => {
        if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
        e.preventDefault();
        const ids = TABS.map((t) => t[0]); const i = ids.indexOf(current);
        const n = ids[(i + (e.key === 'ArrowDown' ? 1 : ids.length - 1)) % ids.length]; selectTab(n); tabs[n].focus();
      });
      rootEl = h('div', { id: 'bv-panel-root', 'aria-hidden': 'true' },
        h('div', { class: 'bv-scrim', onclick: () => close() }),
        h('aside', { class: 'bv-panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'BOOSTERVISION Control Room' },
          h('header', { class: 'bv-panel__head' }, glint('bv-panel__glint'),
            h('div', null, h('div', { class: 'bv-panel__title bv-metal-text', text: 'Control Room' }), statusEl),
            h('button', { class: 'bv-btn bv-btn--sm bv-btn--ghost bv-panel__x', type: 'button', 'aria-label': 'Close Control Room', onclick: () => close() }, 'Esc ×')),
          tabBar, body));
      rootEl.addEventListener('keydown', (e) => {
        if (e.key === 'Tab') { // focus trap
          const f = $$('button, input, select, textarea, a[href], [tabindex="0"]', rootEl).filter((x) => x.offsetParent !== null);
          if (!f.length) return;
          if (e.shiftKey && doc.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && doc.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
        }
      });
      doc.body.append(rootEl);
      selectTab(current);
      on('config:user', debounce(() => { if (isOpen() && Math.random() < .5) buddy.say('settings'); }, 900));
    }
    function open(tab) {
      if (!rootEl) build();
      if (tab) selectTab(tab); else if (panes[current]) selectTab(current);
      lastFocus = doc.activeElement;
      rootEl.classList.add('is-open'); rootEl.setAttribute('aria-hidden', 'false');
      statusEl.textContent = pick(GLINT_LINES);
      requestAnimationFrame(() => tabs[current] && tabs[current].focus());
    }
    function close() {
      if (!isOpen()) return;
      rootEl.classList.remove('is-open'); rootEl.setAttribute('aria-hidden', 'true');
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
    const toggle = () => (isOpen() ? close() : open());
    return { open, close, toggle, isOpen };
  })();

  /* ------------------------------------------------------------------ *
   * 24 · COMMAND PALETTE
   * ------------------------------------------------------------------ */
  const palette = (() => {
    let rootEl, input, list, items = [], sel = 0;
    const isOpen = () => !!rootEl && rootEl.classList.contains('is-open');
    function commands() {
      const toggle = (k, label, icon) => ({ g: 'Modes', icon, label: `${cfg[k] ? 'Disable' : 'Enable'} ${label}`, run: () => setCfg({ [k]: !cfg[k] }) });
      const nav = (label, url, icon) => ({ g: 'Go to', icon, label, run: () => go(url) });
      const vid = watch.video();
      const out = [
        nav('Home · Broadcast deck', '/', '⌂'), nav('Subscriptions', '/feed/subscriptions', '★'), nav('History · Temporal log', '/feed/history', '⟲'),
        nav('Watch later', '/playlist?list=WL', '◷'), nav('Liked videos', '/playlist?list=LL', '♥'), nav('Your library', '/feed/you', '▤'),
        { g: 'Control Room', icon: '⚙', label: 'Open Control Room', run: () => panel.open() },
        { g: 'Control Room', icon: '▤', label: 'Open Archive (lineup & chronomarks)', run: () => panel.open('archive') },
        { g: 'Control Room', icon: '▦', label: 'Open Ratings (viewing stats)', run: () => panel.open('stats') },
        { g: 'Control Room', icon: '⌨', label: 'Edit keyboard shortcuts', run: () => panel.open('keys') },
        toggle('cinema', 'cinema mode', '◐'), toggle('focus', 'focus mode', '◎'), toggle('float', 'floating player', '⧉'),
        toggle('hideShorts', 'hide Shorts', '▯'), toggle('art', 'character art', '☺'), toggle('buddy', 'chibi companion', '✦'), toggle('env', 'animated background', '✧'),
        { g: 'Lineup', icon: '▶', label: `Play next in lineup (${queue.list().length})`, run: () => queue.playNext() },
        { g: 'Motion', icon: '≋', label: 'Motion: full', run: () => setCfg({ motion: 'full' }) },
        { g: 'Motion', icon: '≈', label: 'Motion: reduced', run: () => setCfg({ motion: 'reduced' }) },
        { g: 'Motion', icon: '–', label: 'Motion: off (performance mode)', run: () => setCfg({ motion: 'off', env: false }) },
        ...Object.entries(PRESETS).map(([k, p]) => ({ g: 'Livery', icon: '◆', label: `Livery: ${p.name}`, run: () => setCfg({ preset: k, accent: '' }) })),
      ];
      if (router.page === 'watch' && vid) {
        out.unshift(
          { g: 'This video', icon: '◆', label: `Chronomark ${fmtTime(vid.currentTime)}`, run: () => watch.promptMark() },
          { g: 'This video', icon: '+', label: 'Add to lineup', run: () => watch.queueCurrent() },
          ...[1, 1.25, 1.5, 1.75, 2].map((r) => ({ g: 'This video', icon: '»', label: `Speed ${r}×`, run: () => watch.setSpeed(r) })));
      }
      for (const it of queue.list().slice(0, 20)) out.push({ g: 'Lineup', icon: '▷', label: it.title || it.id, run: () => { queue.remove(it.id); go('/watch?v=' + encodeURIComponent(it.id)); } });
      for (const [id, rec] of Object.entries(chrono.all())) for (const m of rec.marks.slice(0, 10)) out.push({ g: 'Chronomarks', icon: '◆', label: `${fmtTime(m.t)} ${m.note || ''} — ${rec.title || id}`, run: () => go(`/watch?v=${encodeURIComponent(id)}&t=${m.t}s`) });
      return out;
    }
    /** subsequence fuzzy match → score + highlighted fragment list */
    function fuzzy(q, text) {
      if (!q) return { score: 0, parts: [text] };
      const t = text.toLowerCase(); const qq = q.toLowerCase();
      const direct = t.indexOf(qq);
      if (direct >= 0) return { score: 100 - direct, parts: [text.slice(0, direct), h('mark', { text: text.slice(direct, direct + qq.length) }), text.slice(direct + qq.length)] };
      let i = 0, score = 0; const parts = []; let buf = '';
      for (let j = 0; j < text.length; j++) {
        if (i < qq.length && t[j] === qq[i]) { if (buf) parts.push(buf); buf = ''; parts.push(h('mark', { text: text[j] })); i++; score += 2; }
        else buf += text[j];
      }
      if (buf) parts.push(buf);
      return i === qq.length ? { score, parts } : null;
    }
    function render() {
      const q = input.value.trim();
      const all = commands();
      items = [];
      for (const c of all) { const m = fuzzy(q, c.label); if (m) items.push({ ...c, ...m }); }
      if (q) items.sort((a, b) => b.score - a.score);
      if (q) items.push({ g: 'YouTube', icon: '⌕', label: `Search YouTube for “${q}”`, parts: [`Search YouTube for “${q}”`], run: () => go('/results?search_query=' + encodeURIComponent(q)) });
      items = items.slice(0, 60);
      sel = clamp(sel, 0, Math.max(0, items.length - 1));
      list.textContent = '';
      let lastG = '';
      items.forEach((it, i) => {
        if (it.g !== lastG && !q) { list.append(h('div', { class: 'bv-pal__group', text: it.g })); lastG = it.g; }
        list.append(h('div', { class: 'bv-pal__opt', role: 'option', id: 'bv-opt-' + i, 'aria-selected': String(i === sel), onclick: () => runAt(i), onpointermove: () => { if (sel !== i) { sel = i; paintSel(); } } },
          h('i', { text: it.icon || '·' }), h('span', null, it.parts), q ? h('small', { style: 'color:var(--bv-text-3);font:600 9.5px/1 var(--bv-font-ui);letter-spacing:.14em;text-transform:uppercase', text: it.g }) : null));
      });
      input.setAttribute('aria-activedescendant', items.length ? 'bv-opt-' + sel : '');
    }
    function paintSel() {
      $$('.bv-pal__opt', list).forEach((o) => o.setAttribute('aria-selected', String(o.id === 'bv-opt-' + sel)));
      const cur = $('#bv-opt-' + sel, list); cur && cur.scrollIntoView({ block: 'nearest' });
      input.setAttribute('aria-activedescendant', 'bv-opt-' + sel);
    }
    function runAt(i) { const it = items[i]; if (!it) return; close(); it.run(); }
    function build() {
      input = h('input', { class: 'bv-pal__input', type: 'text', placeholder: 'Type a command, a lineup title, a chronomark… or search YouTube', 'aria-label': 'Command', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'bv-pal-list', autocomplete: 'off', spellcheck: 'false' });
      list = h('div', { class: 'bv-pal__list', role: 'listbox', id: 'bv-pal-list' });
      rootEl = h('div', { id: 'bv-pal-root', 'aria-hidden': 'true' },
        h('div', { class: 'bv-scrim', onclick: () => close() }),
        h('div', { class: 'bv-pal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'BOOSTERVISION command palette' },
          h('div', { class: 'bv-pal__top' }, glint(), input),
          list,
          h('div', { class: 'bv-pal__foot' }, h('span', null, h('span', { class: 'bv-kbd', text: '↑↓' }), ' navigate'), h('span', null, h('span', { class: 'bv-kbd', text: 'Enter' }), ' run'), h('span', null, h('span', { class: 'bv-kbd', text: 'Esc' }), ' close'))));
      input.addEventListener('input', () => { sel = 0; render(); });
      input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); paintSel(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); paintSel(); }
        else if (e.key === 'Enter') { e.preventDefault(); runAt(sel); }
        else if (e.key === 'Escape') { e.preventDefault(); close(); }
        else if (comboFromEvent(e) === cfg.keys.palette) { e.preventDefault(); close(); }
      });
      doc.body.append(rootEl);
    }
    let lastFocus;
    function open() { if (!rootEl) build(); lastFocus = doc.activeElement; rootEl.classList.add('is-open'); rootEl.setAttribute('aria-hidden', 'false'); input.value = ''; sel = 0; render(); input.focus(); }
    function close() { if (!isOpen()) return; rootEl.classList.remove('is-open'); rootEl.setAttribute('aria-hidden', 'true'); lastFocus && lastFocus.focus && lastFocus.focus(); }
    const toggle = () => (isOpen() ? close() : open());
    return { open, close, toggle, isOpen };
  })();

  /* ------------------------------------------------------------------ *
   * 25 · ORCHESTRATION — one debounced observer, idempotent sync()
   * ------------------------------------------------------------------ */
  function syncAll() {
    styles.keepLast();
    brand.sync();
    hero.sync();
    cameo.sync();
    buddy.sync();
    env.sync();
    watch.sync();
    feed.run();
    reactions.checkAnomalies();
  }
  const scheduleSync = (() => {
    let pending = false;
    return () => { if (pending) return; pending = true; setTimeout(() => idle(() => { pending = false; try { syncAll(); } catch (e) { console.error('[BOOSTERVISION] sync', e); } }), 180); };
  })();
  function isOurs(n) { return n.nodeType === 1 && (n.id && n.id.startsWith('bv-') || (n.className && typeof n.className === 'string' && n.className.startsWith('bv-'))); }
  let mo;
  function observe() {
    const target = $('ytd-app') || doc.body;
    mo = new MutationObserver((records) => {
      for (const r of records) {
        const t = r.target;
        if (t.nodeType === 1 && (t.closest('#movie_player, [id^="bv-"], .bv-host, #bv-console') || t.matches('yt-formatted-string, span'))) continue;
        let relevant = false;
        for (const n of r.addedNodes) if (n.nodeType === 1 && !isOurs(n)) { relevant = true; break; }
        if (relevant) { scheduleSync(); return; }
      }
    });
    mo.observe(target, { childList: true, subtree: true });
  }

  function start() {
    applyConfig();
    styles.inject();
    boot.run();
    const ready = () => {
      router.update();
      styles.dedupe();
      setTimeout(styles.dedupe, 1500);
      queue.init(); watch.init(); reactions.init();
      window.addEventListener('keydown', onKey, true);
      doc.addEventListener('yt-navigate-start', (e) => jump.start((e.detail && e.detail.url) || ''));
      doc.addEventListener('yt-navigate-finish', () => { router.update(); jump.arrive(); syncAll(); setTimeout(scheduleSync, 600); });
      doc.addEventListener('yt-page-data-updated', () => { router.update(); scheduleSync(); });
      window.addEventListener('popstate', () => { router.update(); scheduleSync(); });
      on('config', scheduleSync);
      mqReduce.addEventListener && mqReduce.addEventListener('change', () => { applyConfig(); emit('config', {}); });
      syncAll();
      observe();
      // YouTube builds the masthead lazily; poll briefly as a safety net, then rely on the observer.
      let n = 0; const iv = setInterval(() => { scheduleSync(); if (++n > 8) clearInterval(iv); }, 750);
      console.info('%c BOOSTERVISION ' + VERSION + ' %c on air from 2462 ', 'background:#FFD638;color:#071324;font-weight:700', 'background:#071324;color:#FFD638');
    };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ready, { once: true }); else ready();
  }
  start();
});
})();
