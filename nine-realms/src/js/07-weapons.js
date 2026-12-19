
  /* ------------------------------------------------------------------ *
   * STORMBREAKER — the dramatic transition. It turns into place, the
   * Bifrost opens behind it, the action happens, it is gone (≈1.2 s).
   * Never a standing obstruction; skipped entirely with reduced motion.
   * ------------------------------------------------------------------ */
  function stormbreakerFx(label, then) {
    const E = eff();
    if (!E.stormbreaker || motionLevel() !== 'full' || !doc.body) { then && then(); return; }
    const el = h('div', { id: 'tn-sb', 'aria-hidden': 'true' },
      h('div', { class: 'tn-sb__iris' }),
      E.art && assets.has('stormbreaker') ? h('div', { class: 'tn-sb__axe', 'data-tn-fallback': '' }, assets.img('stormbreaker', '')) : h('div', { class: 'tn-sb__glyph' }, GLYPH.sigil()),
      label ? h('div', { class: 'tn-sb__label' }, h('span', { class: 'tn-inscr', text: label })) : null);
    $('#tn-sb') && $('#tn-sb').remove();
    doc.body.append(el);
    setTimeout(() => { storm.strike(); then && then(); }, 520);
    setTimeout(() => el.classList.add('is-out'), 1050);
    setTimeout(() => el.remove(), 1500);
  }

  /* ------------------------------------------------------------------ *
   * MJOLNIR — the floating command launcher.
   * Lifts on approach, emits a charge, reveals six commands, settles back.
   * Now and then it is unwilling to be lifted (it slides aside — once — and
   * still opens if you catch it). Keyboard focus never triggers that.
   * ------------------------------------------------------------------ */
  const mjolnir = (() => {
    let el, handle, menu, arcs, open = false, dodging = false, lastDodge = 0, throg = false, approachArmed = true;
    const COMMANDS = () => [
      { id: 'cinema', label: 'Ginnungagap', sub: 'Cinema mode', icon: 'void', run: () => toggleCinema() },
      { id: 'sight', label: "Heimdall's Sight", sub: 'Search & commands', icon: 'sight', run: () => sight.open() },
      { id: 'queue', label: 'The Royal Queue', sub: `${archives.queue().length} waiting`, icon: 'queue', run: () => (archives.queue().length && router.page === 'watch' ? archives.playNext() : book.open('archives')) },
      { id: 'bookmark', label: 'Book of the Odinson', sub: router.page === 'watch' ? 'Bookmark this moment' : 'Notes & bookmarks', icon: 'bookmark', run: () => (router.page === 'watch' ? watch.bookmark() : book.open()) },
      { id: 'theme', label: 'Realm', sub: ENVS[eff().env].name, icon: 'theme', run: () => council.open('realm') },
      { id: 'nav', label: 'Yggdrasil', sub: 'Map of the Nine Realms', icon: 'tree', run: () => yggdrasil.open() },
    ];
    function build() {
      throg = eggs.rollThrog();
      handle = h('button', { type: 'button', class: 'tn-mj__handle', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-controls': 'tn-mj-menu', 'aria-label': throg ? 'A frog holding a very small hammer — commands' : 'Mjolnir — commands' },
        h('span', { class: 'tn-mj__charge', 'aria-hidden': 'true' }),
        throg ? h('span', { class: 'tn-mj__frog' }, GLYPH.frog()) : h('span', { class: 'tn-mj__hammer', 'data-tn-fallback': '' }, assets.img('mjolnir', 'tn-mj__img')),
        h('span', { class: 'tn-mj__fallback', 'aria-hidden': 'true' }, ICONS.hammer()));
      arcs = s('svg', { class: 'tn-mj__arcs', viewBox: '-60 -60 120 120', 'aria-hidden': 'true' });
      menu = h('div', { class: 'tn-mj__menu', id: 'tn-mj-menu', role: 'menu', 'aria-label': 'Mjolnir commands' });
      el = h('div', { id: 'tn-mjolnir', class: throg ? 'is-throg' : '' }, arcs, menu, handle);
      handle.addEventListener('click', onClick);
      handle.addEventListener('keydown', (e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); openMenu(true); } });
      menu.addEventListener('keydown', onMenuKey);
      el.addEventListener('pointerenter', lift); el.addEventListener('pointerleave', () => { if (!open) el.classList.remove('is-lifted'); approachArmed = true; });
      doc.addEventListener('pointerdown', onOutside, true);
      window.addEventListener('pointermove', onApproach, { passive: true });
      doc.body.append(el);
      // if the hammer art is missing the glyph fallback shows (CSS: [data-tn-failed])
    }
    function lift() { el.classList.add('is-lifted'); }
    function charge() {
      arcs.textContent = '';
      for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + (i - 1.5) * .5; arcs.append(s('path', { class: 'tn-arc', d: boltPath(0, 0, Math.cos(a) * 52, Math.sin(a) * 52, .4, 4) })); }
      el.classList.remove('is-charging'); void el.offsetWidth; el.classList.add('is-charging');
    }
    function renderMenu() {
      menu.textContent = '';
      const cmds = COMMANDS();
      cmds.forEach((c, i) => {
        // A column rising from the hammer, bowed gently outward like a bolt's path; first command on top.
        const n = cmds.length, t = n > 1 ? i / (n - 1) : 0;
        const x = 34 + Math.sin(t * Math.PI) * 26, y = -64 - (n - 1 - i) * 52;
        menu.append(h('button', { type: 'button', role: 'menuitem', class: 'tn-mj__item', tabIndex: -1, style: { '--x': x.toFixed(1) + 'px', '--y': y.toFixed(1) + 'px', '--i': n - 1 - i }, onclick: () => { closeMenu(true); c.run(); } },
          h('span', { class: 'tn-mj__ico' }, ICONS[c.icon]()), h('span', { class: 'tn-mj__txt' }, h('b', { text: c.label }), h('small', { text: c.sub }))));
      });
    }
    function openMenu(focusFirst) {
      if (open) return;
      open = true; renderMenu(); lift(); charge();
      el.classList.add('is-open'); handle.setAttribute('aria-expanded', 'true');
      if (focusFirst) requestAnimationFrame(() => { const f = menu.querySelector('button'); f && f.focus(); });
      companion.notice('launcher');
    }
    function closeMenu(returnFocus) {
      if (!open) return;
      open = false;
      el.classList.remove('is-open', 'is-lifted', 'is-charging');
      el.classList.remove('is-landing'); void el.offsetWidth; el.classList.add('is-landing');
      setTimeout(() => el && el.classList.remove('is-landing'), 700);
      handle.setAttribute('aria-expanded', 'false');
      if (returnFocus) handle.focus({ preventScroll: true });
    }
    function onClick() {
      if (throg) { eggs.throgCaught(); throg = false; const f = handle.querySelector('.tn-mj__frog'); f && f.replaceWith(h('span', { class: 'tn-mj__hammer', 'data-tn-fallback': '' }, assets.img('mjolnir', 'tn-mj__img'))); el.classList.remove('is-throg'); handle.setAttribute('aria-label', 'Mjolnir — commands'); return; }
      if (dodging) eggs.achieve('worthy');
      open ? closeMenu(true) : openMenu(false);
    }
    function onMenuKey(e) {
      const items = $$('.tn-mj__item', menu); const i = items.indexOf(doc.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); closeMenu(true); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      else if (e.key === 'Home') { e.preventDefault(); items[0].focus(); } else if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
      else if (e.key === 'Tab') closeMenu(false);
    }
    /** The worthiness test: rare, cosmetic, a single sidestep, never blocks a click. */
    function onApproach(e) {
      const E = eff();
      if (!el || open || dodging || !E.worthy || !E.eggs || motionLevel() !== 'full' || throg) return;
      const r = handle.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const d = Math.hypot(e.clientX - cx, e.clientY - cy);
      if (d > 140) { approachArmed = true; return; }
      if (d > 90 || !approachArmed) return;
      approachArmed = false;
      if (performance.now() - lastDodge < 240000 || Math.random() > .18) return;
      lastDodge = performance.now(); dodging = true;
      const dx = e.clientX < cx ? 30 : -30;
      el.style.setProperty('--dodge-x', dx + 'px');
      el.classList.add('is-dodging');
      companion.notice('dodge');
      setTimeout(() => { el && el.classList.remove('is-dodging'); dodging = false; }, 1100);
    }
    function onOutside(e) { if (open && el && !el.contains(e.target)) closeMenu(false); }
    function teardown() {
      if (!el) return;
      el.remove(); el = null; open = false; throg = false;
      window.removeEventListener('pointermove', onApproach); doc.removeEventListener('pointerdown', onOutside, true);
    }
    function sync() {
      const want = eff().launcher;
      if (want && !el) build(); else if (!want && el) teardown();
      else if (el && !el.isConnected) doc.body.append(el);
    }
    /** Rebuild from scratch (used when a frog takes the hammer's place). */
    function rebuild() { teardown(); sync(); }
    return { sync, rebuild, isOpen: () => open, close: () => closeMenu(false) };
  })();
