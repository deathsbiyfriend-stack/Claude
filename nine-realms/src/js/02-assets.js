
  /* ------------------------------------------------------------------ *
   * ASSETS — the user's artwork, extracted by tools/extract_assets.py
   * ------------------------------------------------------------------ */
  const assets = (() => {
    const urls = new Map();
    /** A hosted copy of dist/assets/, if the user set a valid https base. */
    const base = () => { const b = (cfg.assetBase || '').trim(); return /^https:\/\/[^\s"'()<>]+$/.test(b) ? b.replace(/\/?$/, '/') : ''; };
    function url(name) {
      const b = base();
      if (b) return b + name + '.webp';
      if (urls.has(name)) return urls.get(name);
      let u = null;
      if (ASSETS[name]) {
        try {
          const bin = atob(ASSETS[name].d);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          u = URL.createObjectURL(new Blob([bytes], { type: ASSETS[name].t || 'image/webp' }));
        } catch (e) { console.warn('[Nine Realms] asset decode failed', name, e); }
      }
      urls.set(name, u);
      return u;
    }
    const meta = (name) => ASSETS[name] || {};
    const has = (name) => !!(base() || ASSETS[name]);
    /** <img> that hides its [data-tn-fallback] wrapper if the art cannot load — the UI never shows a broken image. */
    function img(name, cls, alt = '') {
      const u = url(name);
      const el = h('img', { class: cls || '', alt, decoding: 'async', draggable: 'false' });
      el.addEventListener('error', () => { const w = el.closest('[data-tn-fallback]') || el; w.style.display = 'none'; w.dataset.tnFailed = '1'; }, { once: true });
      if (u) el.src = u; else queueMicrotask(() => el.dispatchEvent(new Event('error')));
      return el;
    }
    const css = (name) => { const u = url(name); return u ? `url("${u}")` : 'none'; };
    life.add(() => { for (const u of urls.values()) if (u && u.startsWith('blob:')) URL.revokeObjectURL(u); urls.clear(); });
    return { url, meta, has, img, css };
  })();

  /* ------------------------------------------------------------------ *
   * GLYPHS — the emblem is traced from the supplied insignia; every
   * other glyph below is an original drawing for this project.
   * ------------------------------------------------------------------ */
  /** The primary emblem (vectorised from the user's circular Mjolnir insignia). */
  function emblem({ cls = '', fill = 'gold', sheen = false, title = '' } = {}) {
    const g = nextId('eg'), clip = nextId('ec'), sh = nextId('es');
    const gold = s('linearGradient', { id: g, x1: '0', y1: '0', x2: '.4', y2: '1' },
      s('stop', { offset: '0', 'stop-color': 'var(--tn-accent-hi, #EAD7A8)' }), s('stop', { offset: '.45', 'stop-color': 'var(--tn-accent, #C4A36B)' }), s('stop', { offset: '1', 'stop-color': 'var(--tn-accent-lo, #8C7143)' }));
    return s('svg', { viewBox: EMBLEM.viewBox, class: 'tn-emblem ' + cls, role: title ? 'img' : null, 'aria-hidden': title ? null : 'true', 'aria-label': title || null, focusable: 'false' },
      s('defs', null, gold,
        s('linearGradient', { id: sh, x1: '0', y1: '0', x2: '1', y2: '0' }, s('stop', { offset: '0', 'stop-color': '#fff', 'stop-opacity': '0' }), s('stop', { offset: '.5', 'stop-color': '#fff', 'stop-opacity': '.9' }), s('stop', { offset: '1', 'stop-color': '#fff', 'stop-opacity': '0' })),
        s('clipPath', { id: clip }, s('path', { d: EMBLEM.d, 'clip-rule': 'evenodd' }))),
      s('path', { class: 'tn-emblem__fill', d: EMBLEM.d, 'fill-rule': 'evenodd', fill: fill === 'gold' ? `url(#${g})` : fill }),
      sheen ? s('g', { 'clip-path': `url(#${clip})` }, s('rect', { class: 'tn-emblem__sheen', x: '-50', y: '-10', width: '34', height: '120', fill: `url(#${sh})`, transform: 'skewX(-18)' })) : null);
  }
  /** The illustrated Mjolnir with its impact cracks as a separate layer (they draw in on hover). */
  function crackedHammer(cls = '') {
    return h('div', { class: 'tn-cracked ' + cls, 'data-tn-fallback': '' }, assets.img('mjolnir-ink-body', 'tn-cracked__body'), assets.img('mjolnir-ink-cracks', 'tn-cracked__cracks'));
  }
  /** Lightning: recursive midpoint displacement (with Kirby-style forks). Returns an SVG path d. */
  function boltPath(x0, y0, x1, y1, rough = .22, depth = 5, forks = true) {
    const segs = [[x0, y0, x1, y1]]; const branches = [];
    for (let d = 0; d < depth; d++) {
      const next = [];
      for (const [ax, ay, bx, by] of segs) {
        const len = Math.hypot(bx - ax, by - ay);
        const mx = (ax + bx) / 2 + (Math.random() - .5) * len * rough, my = (ay + by) / 2 + (Math.random() - .5) * len * rough;
        next.push([ax, ay, mx, my], [mx, my, bx, by]);
        if (forks && d < 3 && Math.random() < .22) branches.push([mx, my, mx + (bx - ax) * rand(.3, .6) + rand(-1, 1) * len * .3, my + (by - ay) * rand(.3, .6)]);
      }
      segs.splice(0, segs.length, ...next);
    }
    let d = `M${segs[0][0].toFixed(1)} ${segs[0][1].toFixed(1)}` + segs.map((q) => ` L${q[2].toFixed(1)} ${q[3].toFixed(1)}`).join('');
    for (const b of branches) d += ' ' + boltPath(b[0], b[1], b[2], b[3], rough * 1.1, 3, false);
    return d;
  }
  /** "Kirby krackle": clustered dots of negative energy — a homage to the King's cosmic shorthand. */
  function krackle(n = 14, cls = '') {
    const g = s('g', { class: 'tn-krackle ' + cls });
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), r = Math.pow(Math.random(), .6) * 40;
      g.append(s('circle', { cx: (Math.cos(a) * r).toFixed(1), cy: (Math.sin(a) * r).toFixed(1), r: rand(1.2, 4.6).toFixed(1) }));
    }
    return s('svg', { viewBox: '-50 -50 100 100', 'aria-hidden': 'true', class: 'tn-krackle-svg' }, g);
  }
  /** Original silhouettes (generic animals; not traced from any artwork). */
  const GLYPH = {
    raven: () => s('svg', { viewBox: '0 0 64 40', class: 'tn-raven', 'aria-hidden': 'true' },
      s('path', { class: 'tn-raven__wing', d: 'M24 19 C26 12 31 5 40 1 C41 7 39 13 35 18 Z' }),
      s('path', { d: 'M1 23 L7 21 C12 18 18 17 24 18 L35 18 C42 17 49 18 54 21 L63 20 L56 24 C50 27 43 29 35 28 L29 35 L28 28 C20 28 11 27 4 24 Z' }),
      s('circle', { cx: '8.5', cy: '21.2', r: '.9', fill: 'var(--tn-energy)' })),
    goat: (cls = '') => s('svg', { viewBox: '0 0 80 60', class: 'tn-goat ' + cls, 'aria-hidden': 'true' },
      s('path', { d: 'M14 22 C12 14 16 8 22 7 C19 11 19 15 21 18 Z', class: 'tn-goat__horn' }),
      s('path', { d: 'M18 18 C14 18 9 22 8 27 C8 30 10 31 12 31 L13 36 L16 33 L19 28 C22 30 26 31 30 31 L58 30 C64 30 68 27 69 22 C70 19 72 18 74 19 C72 16 68 16 66 19 C60 17 40 17 30 19 C26 17 22 16 18 18 Z' }),
      s('g', { class: 'tn-goat__legs' },
        s('rect', { x: '27', y: '29', width: '3.4', height: '21', rx: '1.4' }), s('rect', { x: '33', y: '29', width: '3.4', height: '21', rx: '1.4' }),
        s('rect', { x: '55', y: '28', width: '3.4', height: '22', rx: '1.4' }), s('rect', { x: '61', y: '27', width: '3.4', height: '22', rx: '1.4' }))),
    frog: () => s('svg', { viewBox: '0 0 64 64', class: 'tn-frog', 'aria-hidden': 'true' },
      s('path', { d: 'M12 46 C8 38 10 26 20 22 C22 14 30 12 32 18 C34 12 42 14 44 22 C54 26 56 38 52 46 C58 47 60 52 56 54 L44 54 C40 56 24 56 20 54 L8 54 C4 52 6 47 12 46 Z' }),
      s('circle', { cx: '25', cy: '21', r: '2.6', fill: 'var(--tn-s0)' }), s('circle', { cx: '39', cy: '21', r: '2.6', fill: 'var(--tn-s0)' }),
      s('path', { d: 'M26 32 Q32 36 38 32', fill: 'none', stroke: 'var(--tn-s0)', 'stroke-width': '1.6', 'stroke-linecap': 'round' }),
      // the frog's own very small hammer
      s('g', { transform: 'translate(46 30) rotate(25)' }, s('rect', { x: '-1', y: '0', width: '2', height: '12', rx: '.8' }), s('rect', { x: '-5', y: '-5', width: '10', height: '6', rx: '1' }))),
    /** The Skyforge Sigil — an ORIGINAL mark for the #337 homage (not any published insignia). */
    sigil: () => s('svg', { viewBox: '-50 -50 100 100', class: 'tn-sigil', 'aria-hidden': 'true' },
      s('circle', { r: '44', fill: 'none', stroke: 'currentColor', 'stroke-width': '3' }),
      s('circle', { r: '36', fill: 'none', stroke: 'currentColor', 'stroke-width': '1', 'stroke-dasharray': '2 4' }),
      s('path', { d: 'M0 -30 L7 -6 L30 0 L7 6 L0 30 L-7 6 L-30 0 L-7 -6 Z', fill: 'currentColor', opacity: '.25' }),
      s('path', { d: 'M-16 -22 H16 V-10 H4 V26 H-4 V-10 H-16 Z', fill: 'currentColor' }),
      s('path', { d: 'M-30 10 L-12 2 M30 10 L12 2', stroke: 'currentColor', 'stroke-width': '3', 'stroke-linecap': 'round' })),
    eye: (closed = true) => s('svg', { viewBox: '0 0 100 50', class: 'tn-eye', 'aria-hidden': 'true' },
      s('path', { class: 'tn-eye__lid', d: closed ? 'M6 25 Q50 47 94 25' : 'M6 25 Q50 -6 94 25 Q50 56 6 25 Z', fill: 'none', stroke: 'currentColor', 'stroke-width': '3', 'stroke-linecap': 'round' }),
      closed ? s('path', { d: 'M24 33 l-4 7 M38 37 l-2 8 M50 38 v8 M62 37 l2 8 M76 33 l4 7', stroke: 'currentColor', 'stroke-width': '2.4', 'stroke-linecap': 'round' }) : s('circle', { cx: '50', cy: '25', r: '11', fill: 'currentColor' })),
  };
  const ic = (...paths) => () => s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, paths.map((d) => s('path', { d })));
  const ICONS = {
    asgard: ic('M3 20h18', 'M5 20V10l3-2v12', 'M10 20V6l2-3 2 3v14', 'M16 20V8l3 2v10'),
    midgard: ic('M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18', 'M3 12h18', 'M12 3c3 3 3 15 0 18c-3-3-3-15 0-18'),
    valhalla: ic('M4 10l8-6 8 6', 'M6 10v9h12v-9', 'M12 13v3l2 1'),
    well: ic('M5 9h14', 'M6 9v9a6 3 0 0 0 12 0V9', 'M12 3v6', 'M9 5h6'),
    archives: ic('M4 5h16v4H4z', 'M5 9v10h14V9', 'M10 13h4'),
    sight: ic('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12', 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6'),
    crossroads: ic('M12 3v18', 'M12 7l6-3', 'M12 12l-6-3', 'M12 17l6-3'),
    book: ic('M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z', 'M5 17a3 3 0 0 1 3-3h11', 'M9 8h6'),
    council: ic('M12 3l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 15.4 7.2 17.9l.9-5.4L4.2 8.7l5.4-.8z'),
    void: ic('M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18', 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8'),
    bookmark: ic('M6 3h12v18l-6-4-6 4z'),
    queue: ic('M4 6h12', 'M4 12h12', 'M4 18h8', 'M17 15l4 3-4 3z'),
    theme: ic('M12 3a9 9 0 1 0 9 9c-4 1-9-4-9-9z'),
    tree: ic('M12 21v-9', 'M12 12c-4 0-7-3-7-6 3 0 7 2 7 6z', 'M12 12c4 0 7-3 7-6-3 0-7 2-7 6z', 'M12 16c-3 1-6 3-8 5', 'M12 16c3 1 6 3 8 5'),
    note: ic('M4 20l4-1 11-11-3-3L5 16z', 'M14 6l3 3'),
    moon: ic('M20 14a8 8 0 1 1-10-10 7 7 0 0 0 10 10z'),
    snow: ic('M12 2v20', 'M4 7l16 10', 'M4 17L20 7', 'M9 4l3 2 3-2', 'M9 20l3-2 3 2'),
    bolt: ic('M13 2L4 14h7l-1 8 9-12h-7z'),
    plus: ic('M12 5v14', 'M5 12h14'),
    x: ic('M6 6l12 12', 'M18 6L6 18'),
    speed: ic('M4 15a8 8 0 1 1 16 0', 'M12 15l4-5'),
    mute: ic('M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18', 'M6 6l12 12'),
    play: ic('M7 4l12 8-12 8z'),
    trash: ic('M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13'),
    up: ic('M12 19V5', 'M6 11l6-6 6 6'),
    down: ic('M12 5v14', 'M6 13l6 6 6-6'),
    hammer: ic('M4 8h10v5H4z', 'M9 13v8', 'M14 9l3-1v4l-3-1'),
  };
