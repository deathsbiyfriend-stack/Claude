// ==UserScript==
// @name         THOR: THE NINE REALMS — An Asgardian Multimedia Experience
// @namespace    nine-realms.asgard
// @version      1.0.1
// @updateURL    https://raw.githubusercontent.com/deathsbiyfriend-stack/Claude/claude/booster-gold-youtube-0sgear/nine-realms/dist/nine-realms.user.js
// @downloadURL  https://raw.githubusercontent.com/deathsbiyfriend-stack/Claude/claude/booster-gold-youtube-0sgear/nine-realms/dist/nine-realms.user.js
// @description  YouTube as Heimdall's archive of Midgard: the Living Storm, Bifrost navigation, Mjolnir & Stormbreaker commands, a chibi companion, Heimdall's Sight, the Book of the Odinson, the Royal Archives, Odinsleep, eight environments and a great many secrets.
// @author       THE NINE REALMS
// @match        https://www.youtube.com/*
// @exclude      https://www.youtube.com/live_chat*
// @exclude      https://www.youtube.com/embed/*
// @run-at       document-start
// @grant        none
// @noframes
// @license      MIT (code) — artwork credits in the All-Father's Council › Credits
// ==/UserScript==

/*
 * Source layout (concatenated by tools/build.py, in this order):
 *   00-core        DOM builders (Trusted-Types safe), bus, store, life-cycle
 *   01-config      defaults, environments, effective settings, applyConfig
 *   02-assets      embedded art → Blob URLs, emblem & original glyphs
 *   03-shell       styles, router, realms, Bifrost transitions, boot sequence
 *   04-storm       the Living Storm (WebGL with Canvas-2D fallback)
 *   05-ui          ravens (notifications), modal/drawer primitives, controls
 *   06-art         homepage hero, realm plaques, empty / unavailable states
 *   07-weapons     Mjolnir command launcher, Stormbreaker sequence
 *   08-companion   the chibi companion
 *   09-data        Book of the Odinson (notes, bookmarks), Mimir's Well
 *                  (recent), Royal Archives (collections, tags, queue)
 *   10-watch       watch-page tools, Odinsleep, cinema, Casket preset
 *   11-feed        Warriors Three filters, muted channels, hover chip
 *   12-eggs        Easter eggs and Worthiness
 *   13-panels      All-Father's Council, Heimdall's Sight, Yggdrasil map
 *   14-main        keyboard, orchestration, recovery
 * Every module's sync() is idempotent; one debounced observer drives them.
 */
(() => {
'use strict';
const RECOVERY_KEY = 'ninerealms.ordinary';
// Safe mode: ?tn-safe or #tn-safe in the URL loads YouTube untouched.
if (window.top !== window.self) return; // never inside frames
if (/[?&#]tn-safe\b/.test(location.search + location.hash)) { console.info('[Nine Realms] safe mode — nothing loaded.'); return; }
const whenRoot = (fn) => {
  if (document.documentElement) return fn();
  const mo = new MutationObserver(() => { if (document.documentElement) { mo.disconnect(); fn(); } });
  mo.observe(document, { childList: true });
};
whenRoot(() => {
  if (window.__NINE_REALMS__) return;
  window.__NINE_REALMS__ = true;

  /* ------------------------------------------------------------------ *
   * BUILD-TIME PAYLOADS (filled by tools/build.py)
   * ------------------------------------------------------------------ */
  const ASSETS = /*__ASSETS__*/ {};
  const THEME_CSS = /*__THEME_CSS__*/ '';
  const COMPONENT_CSS = /*__COMPONENT_CSS__*/ '';
  const EMBLEM = /*__EMBLEM__*/ { viewBox: '0 0 100 100', d: 'M50 2A48 48 0 1 1 49.9 2Z' };
  const VERSION = '1.0.1';

  /* ------------------------------------------------------------------ *
   * CORE
   * ------------------------------------------------------------------ */
  const doc = document;
  const root = doc.documentElement;
  const $ = (q, r = doc) => r.querySelector(q);
  const $$ = (q, r = doc) => Array.from(r.querySelectorAll(q));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const SVGNS = 'http://www.w3.org/2000/svg';
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  let uid = 0;
  const nextId = (p = 'tn') => `${p}-${++uid}`;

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
      else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
      else if (k === 'ref') v(el);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (!isSvg && (k === 'value' || k === 'checked' || k === 'hidden' || k === 'disabled')) el[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  /** HTML builder — never uses innerHTML (YouTube enforces Trusted Types). */
  function h(tag, props, ...kids) { const el = doc.createElement(tag); setProps(el, props, false); return append(el, kids); }
  /** SVG builder. */
  function s(tag, props, ...kids) { const el = doc.createElementNS(SVGNS, tag); setProps(el, props, true); return append(el, kids); }

  function debounce(fn, ms) {
    let t = 0;
    const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
    d.cancel = () => clearTimeout(t);
    return d;
  }
  const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 800 }) : setTimeout(fn, 60));
  const fmtTime = (sec) => {
    sec = Math.max(0, Math.floor(sec || 0));
    const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
    return (hh ? hh + ':' + String(mm).padStart(2, '0') : mm) + ':' + String(ss).padStart(2, '0');
  };
  const fmtDur = (sec) => {
    sec = Math.round(sec);
    if (sec < 60) return sec + 's';
    const m = Math.round(sec / 60);
    return m < 60 ? m + ' min' : Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm';
  };
  const fmtDate = (ts) => new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const isTyping = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  const vidFromHref = (href) => { try { const u = new URL(href, location.origin); if (u.pathname === '/watch') return u.searchParams.get('v'); const m = u.pathname.match(/^\/shorts\/([\w-]{6,})/); return m ? m[1] : null; } catch { return null; } };
  const thumbUrl = (id) => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`;
  const go = (url) => { location.assign(url); };
  const parseDuration = (txt) => { // "1:02:03" → seconds
    if (!txt) return 0; const m = String(txt).trim().match(/^(\d+):(\d{2})(?::(\d{2}))?$/); if (!m) return 0;
    return m[3] ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) : (+m[1]) * 60 + (+m[2]);
  };

  /** Event bus */
  const bus = new EventTarget();
  const on = (type, fn) => { const l = (e) => fn(e.detail); bus.addEventListener(type, l); return () => bus.removeEventListener(type, l); };
  const emit = (type, detail) => bus.dispatchEvent(new CustomEvent(type, { detail }));

  /** localStorage, namespaced, debounced writes, cross-tab sync. Nothing leaves this browser. */
  const store = (() => {
    const NS = 'ninerealms.';
    const cache = new Map();
    const timers = new Map();
    const read = (k, fallback) => {
      if (cache.has(k)) return cache.get(k);
      let v = fallback;
      try { const raw = localStorage.getItem(NS + k); if (raw != null) v = JSON.parse(raw); } catch { /* corrupted → fallback */ }
      cache.set(k, v);
      return v;
    };
    const flushKey = (k) => { try { localStorage.setItem(NS + k, JSON.stringify(cache.get(k))); } catch (e) { console.warn('[Nine Realms] storage full?', e); } };
    const write = (k, v, now = false) => {
      cache.set(k, v);
      clearTimeout(timers.get(k));
      if (now) { timers.delete(k); flushKey(k); } else timers.set(k, setTimeout(() => { timers.delete(k); flushKey(k); }, 400));
    };
    const keys = () => { const out = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(NS)) out.push(k); } return out; };
    const wipe = () => { for (const t of timers.values()) clearTimeout(t); timers.clear(); cache.clear(); for (const k of keys()) localStorage.removeItem(k); try { for (const k of Object.keys(sessionStorage)) if (k.startsWith(NS)) sessionStorage.removeItem(k); } catch { } };
    window.addEventListener('storage', (e) => {
      if (!e.key || !e.key.startsWith(NS)) return;
      const k = e.key.slice(NS.length);
      cache.delete(k);
      emit('store:' + k, read(k));
    });
    window.addEventListener('pagehide', () => { for (const k of [...timers.keys()]) flushKey(k); });
    return { read, write, wipe, keys, NS };
  })();
  const session = {
    get: (k) => { try { return sessionStorage.getItem('ninerealms.' + k); } catch { return null; } },
    set: (k, v) => { try { sessionStorage.setItem('ninerealms.' + k, v); } catch { } },
  };

  /** Life-cycle registry: anything long-lived registers its teardown here. */
  const life = (() => {
    const fns = new Set();
    return { add: (fn) => { fns.add(fn); return () => fns.delete(fn); }, teardown: () => { for (const f of fns) { try { f(); } catch { } } fns.clear(); } };
  })();
