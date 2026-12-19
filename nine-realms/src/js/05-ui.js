
  /* ------------------------------------------------------------------ *
   * RAVENS — Huginn (thought) and Muninn (memory) carry the notices.
   * ------------------------------------------------------------------ */
  const raven = (() => {
    let wrap, n = 0;
    function ensure() { if (!wrap || !wrap.isConnected) { wrap = h('div', { id: 'tn-ravens', role: 'status', 'aria-live': 'polite' }); doc.body.append(wrap); } }
    /**
     * show({ kicker, title, body, art: 'raven'|'emblem'|<asset name>|'sigil', ms, actions:[{label, run, primary}], tone })
     * Returns the element with .close().
     */
    function show({ kicker = 'A raven arrives', title = '', body = '', art = 'raven', ms = 4600, actions = [], tone = '' } = {}) {
      if (!doc.body) return null;
      ensure();
      const which = (n++ % 2) ? 'Muninn' : 'Huginn';
      let artEl;
      if (art === 'raven') artEl = h('div', { class: 'tn-raven-card__bird', title: which }, GLYPH.raven());
      else if (art === 'emblem') artEl = h('div', { class: 'tn-raven-card__emblem' }, emblem());
      else if (art === 'sigil') artEl = h('div', { class: 'tn-raven-card__emblem tn-raven-card__emblem--sigil' }, GLYPH.sigil());
      else if (art === 'frog') artEl = h('div', { class: 'tn-raven-card__emblem' }, GLYPH.frog());
      else if (art && eff().art && assets.has(art)) artEl = h('div', { class: 'tn-raven-card__art', 'data-tn-fallback': '' }, assets.img(art, ''));
      else artEl = h('div', { class: 'tn-raven-card__bird' }, GLYPH.raven());
      const card = h('div', { class: `tn-raven-card ${tone ? 'tn-raven-card--' + tone : ''} ${eff().ravens ? 'is-flown' : ''}` },
        artEl,
        h('div', { class: 'tn-raven-card__text' },
          h('div', { class: 'tn-raven-card__kicker', text: art === 'raven' && kicker === 'A raven arrives' ? `${which} brings word` : kicker }),
          title ? h('div', { class: 'tn-raven-card__title', text: title }) : null,
          body ? h('div', { class: 'tn-raven-card__body', text: body }) : null,
          actions.length ? h('div', { class: 'tn-raven-card__actions' }, actions.map((a) => h('button', { type: 'button', class: 'tn-btn tn-btn--sm' + (a.primary ? ' tn-btn--gold' : ''), text: a.label, onclick: () => { close(); a.run && a.run(); } }))) : null),
        h('button', { type: 'button', class: 'tn-raven-card__x', 'aria-label': 'Dismiss', onclick: () => close() }, ICONS.x()));
      let t = 0;
      function close() { clearTimeout(t); card.classList.add('is-leaving'); setTimeout(() => card.remove(), 320); }
      card.close = close;
      wrap.append(card);
      while (wrap.children.length > 3) wrap.firstElementChild.remove();
      if (ms) { t = setTimeout(close, ms); card.addEventListener('pointerenter', () => clearTimeout(t)); card.addEventListener('pointerleave', () => { t = setTimeout(close, 2200); }); }
      return card;
    }
    return { show };
  })();

  /* ------------------------------------------------------------------ *
   * MODAL / DRAWER primitive — focus trap, Esc, scrim, focus restore
   * ------------------------------------------------------------------ */
  const OPEN_MODALS = new Set();
  function modal({ id, label, cls = '', kind = 'dialog', build, onOpen, onClose }) {
    let rootEl, box, lastFocus, built = false;
    const isOpen = () => !!rootEl && rootEl.classList.contains('is-open');
    function make() {
      box = h('div', { class: `tn-modal tn-modal--${kind} ${cls}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': label });
      rootEl = h('div', { id, class: 'tn-modal-root', 'aria-hidden': 'true' }, h('div', { class: 'tn-scrim', onclick: () => close() }), box);
      rootEl.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
        if (e.key === 'Tab') {
          const f = $$('button:not([disabled]), input, select, textarea, a[href], [tabindex="0"]', box).filter((x) => x.offsetParent !== null);
          if (!f.length) return;
          if (e.shiftKey && doc.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && doc.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
        }
        // keep YouTube's single-key shortcuts (k, j, l, f…) from firing while typing in our dialogs
        if (isTyping(e.target)) e.stopPropagation();
      });
      doc.body.append(rootEl);
    }
    function open(arg) {
      if (!rootEl || !rootEl.isConnected) { make(); built = false; }
      if (!built) { box.textContent = ''; append(box, [build(arg)]); built = true; }
      lastFocus = doc.activeElement;
      rootEl.classList.add('is-open'); rootEl.setAttribute('aria-hidden', 'false');
      OPEN_MODALS.add(api);
      onOpen && onOpen(arg);
      // Focus at once so keys typed straight after the shortcut land in the dialog; retry next frame if the
      // open transition had not yet made it focusable (and never steal focus an onOpen hook already placed).
      const focusFirst = () => { if (box.contains(doc.activeElement)) return; const f = box.querySelector('[autofocus], [data-tn-focus]') || box.querySelector('button, input, select, textarea, [tabindex="0"]'); f && f.focus({ preventScroll: true }); };
      focusFirst(); requestAnimationFrame(focusFirst);
    }
    function close() {
      if (!isOpen()) return;
      rootEl.classList.remove('is-open'); rootEl.setAttribute('aria-hidden', 'true');
      OPEN_MODALS.delete(api);
      onClose && onClose();
      if (lastFocus && lastFocus.focus && lastFocus.isConnected) lastFocus.focus();
    }
    const rebuild = () => { built = false; if (isOpen()) { box.textContent = ''; append(box, [build()]); built = true; } };
    const api = { open, close, isOpen, rebuild, toggle: (a) => (isOpen() ? close() : open(a)), get box() { return box; } };
    return api;
  }
  const closeAllModals = () => { for (const m of [...OPEN_MODALS]) m.close(); };

  /* ------------------------------------------------------------------ *
   * CONTROL FACTORIES (settings rows)
   * ------------------------------------------------------------------ */
  const ctl = (() => {
    let statusFn = () => {};
    const setStatus = (fn) => { statusFn = fn; };
    const row = (label, hint, control) => h('div', { class: 'tn-row' }, h('div', { class: 'tn-row__text' }, h('div', { class: 'tn-row__label', text: label }), hint ? h('div', { class: 'tn-row__hint', text: hint }) : null), control);
    function sw(key, label, hint) {
      const b = h('button', { class: 'tn-switch', role: 'switch', type: 'button', 'aria-checked': String(!!cfg[key]), 'aria-label': label });
      b.addEventListener('click', () => { setCfg({ [key]: !cfg[key] }); statusFn(`${label}: ${cfg[key] ? 'on' : 'off'}.`); });
      on('config', () => b.setAttribute('aria-checked', String(!!cfg[key])));
      return row(label, hint, b);
    }
    function seg(key, label, opts, hint) {
      const wrap = h('div', { class: 'tn-seg', role: 'group', 'aria-label': label });
      const paint = () => { for (const b of wrap.children) b.setAttribute('aria-pressed', String(String(cfg[key]) === b.dataset.v)); };
      for (const [v, l] of opts) wrap.append(h('button', { type: 'button', dataset: { v: String(v) }, text: l, onclick: () => { setCfg({ [key]: typeof DEFAULTS[key] === 'number' ? +v : v }); statusFn(`${label}: ${l}.`); } }));
      paint(); on('config', paint);
      return row(label, hint, wrap);
    }
    function range(key, label, min, max, step, fmt = (v) => v, hint) {
      const val = h('span', { class: 'tn-range-val', text: fmt(cfg[key]) });
      const inp = h('input', { class: 'tn-range', type: 'range', min, max, step, value: cfg[key], 'aria-label': label });
      inp.addEventListener('input', () => { val.textContent = fmt(+inp.value); setCfg({ [key]: +inp.value }, { silent: true }); });
      inp.addEventListener('change', () => emit('config:user', { [key]: +inp.value }));
      on('config', () => { if (+inp.value !== cfg[key]) { inp.value = cfg[key]; val.textContent = fmt(cfg[key]); } });
      return row(label, hint, h('div', { class: 'tn-range-wrap' }, inp, val));
    }
    function select(key, label, opts, hint) {
      const sel = h('select', { class: 'tn-select', 'aria-label': label }, opts.map(([v, l]) => h('option', { value: v, text: l })));
      sel.value = cfg[key];
      sel.addEventListener('change', () => setCfg({ [key]: sel.value }));
      on('config', () => { if (sel.value !== String(cfg[key])) sel.value = cfg[key]; });
      return row(label, hint, sel);
    }
    function text(key, label, hint, placeholder, multiline = true) {
      const ta = h(multiline ? 'textarea' : 'input', { class: multiline ? 'tn-textarea' : 'tn-input', placeholder, 'aria-label': label, spellcheck: 'false' });
      ta.value = cfg[key] || '';
      ta.addEventListener('input', debounce(() => setCfg({ [key]: ta.value }), 500));
      return h('div', { class: 'tn-field' }, h('div', { class: 'tn-row__label', text: label }), hint ? h('div', { class: 'tn-row__hint', text: hint }) : null, ta);
    }
    const section = (title, ...kids) => h('section', { class: 'tn-sect' }, h('h3', { class: 'tn-sect__title', text: title }), kids);
    return { row, sw, seg, range, select, text, section, setStatus };
  })();

  /** Download helper (export) */
  function download(name, data) {
    const url = URL.createObjectURL(new Blob([typeof data === 'string' ? data : JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = h('a', { href: url, download: name }); doc.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  /** File picker (import) → parsed JSON */
  function pickJSON() {
    return new Promise((resolve, reject) => {
      const inp = h('input', { type: 'file', accept: 'application/json,.json', style: { display: 'none' } });
      inp.addEventListener('change', () => {
        const f = inp.files && inp.files[0]; inp.remove(); if (!f) return reject(new Error('No file chosen'));
        f.text().then((t) => resolve(JSON.parse(t))).catch(reject);
      });
      doc.body.append(inp); inp.click();
    });
  }
