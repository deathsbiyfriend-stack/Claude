
  /* ------------------------------------------------------------------ *
   * BRAND — the emblem and wordmark sit inside YouTube's own logo link
   * (so the link, its tooltip and its keyboard behaviour stay YouTube's).
   * ------------------------------------------------------------------ */
  const brand = (() => {
    let el;
    function sync() {
      const a = $('ytd-masthead ytd-topbar-logo-renderer a#logo, ytd-masthead #logo a');
      if (!a) return;
      if (el && el.parentElement === a) return;
      el = h('span', { id: 'tn-brand', 'aria-hidden': 'true' }, emblem({ cls: 'tn-brand__emblem', sheen: true }),
        h('span', { class: 'tn-brand__words' }, h('span', { class: 'tn-brand__the', text: 'Thor' }), h('span', { class: 'tn-brand__name', text: 'The Nine Realms' })));
      a.append(el); a.classList.add('tn-branded');
      if (!a.getAttribute('aria-label')) a.setAttribute('aria-label', 'YouTube Home — The Nine Realms');
    }
    return { sync };
  })();

  /** Observatory mechanisms: slow brass rings behind the masthead (pure CSS animation). */
  const orrery = (() => {
    let el;
    function build() {
      const ring = (r, dash, cls) => s('circle', { r, class: cls, 'stroke-dasharray': dash });
      el = h('div', { id: 'tn-orrery', 'aria-hidden': 'true' },
        s('svg', { viewBox: '-100 -100 200 200' },
          s('g', { class: 'tn-orrery__a' }, ring(96, '1 5', 'tn-orrery__tick'), ring(88, '', 'tn-orrery__line'), s('circle', { cx: '88', cy: '0', r: '3.4', class: 'tn-orrery__body' })),
          s('g', { class: 'tn-orrery__b' }, ring(66, '12 4 2 4', 'tn-orrery__line'), s('circle', { cx: '0', cy: '-66', r: '2.4', class: 'tn-orrery__body' })),
          s('g', { class: 'tn-orrery__c' }, ring(42, '2 3', 'tn-orrery__tick'), ring(36, '', 'tn-orrery__line'), s('path', { d: 'M-36 0 H36 M0 -36 V36', class: 'tn-orrery__line' }))));
      (doc.body || root).prepend(el);
    }
    function sync() { const want = eff().orrery && motionLevel() !== 'off'; if (want && !el) build(); else if (!want && el) { el.remove(); el = null; } else if (el && !el.isConnected) doc.body.prepend(el); }
    return { sync };
  })();

  /* ------------------------------------------------------------------ *
   * RECOVERY — ordinary YouTube on demand; the Destroyer wipes all.
   * ------------------------------------------------------------------ */
  const recovery = (() => {
    function toggleOrdinary() {
      const now = localStorage.getItem(RECOVERY_KEY) === '1';
      if (now) localStorage.removeItem(RECOVERY_KEY); else localStorage.setItem(RECOVERY_KEY, '1');
      location.reload();
    }
    function destroy() {
      store.wipe(); localStorage.removeItem(RECOVERY_KEY);
      try { sessionStorage.clear(); } catch { }
      location.reload();
    }
    /** Minimal presence while ordinary: only the shortcut back, and a brief hint. */
    function ordinaryMode() {
      const combo = (readCfg(store.read('config', {})).keys || DEFAULT_KEYS).ordinary || DEFAULT_KEYS.ordinary;
      window.addEventListener('keydown', (e) => { if (comboFromEvent(e) === combo) { e.preventDefault(); toggleOrdinary(); } }, true);
      const show = () => {
        const pill = h('button', { type: 'button', style: { position: 'fixed', left: '16px', bottom: '16px', zIndex: '2147483000', padding: '8px 14px', borderRadius: '999px', border: '1px solid rgba(196,163,107,.5)', background: '#101B2B', color: '#E1EAF4', font: '500 12px/1.2 system-ui, sans-serif', cursor: 'pointer', opacity: '.92' }, text: `Ordinary YouTube · ${keyLabel(combo)} or click to return to the Nine Realms`, onclick: toggleOrdinary });
        doc.body.append(pill); setTimeout(() => pill.remove(), 7000);
      };
      if (doc.body) show(); else doc.addEventListener('DOMContentLoaded', show, { once: true });
      console.info('[Nine Realms] ordinary YouTube (recovery mode).');
    }
    return { toggleOrdinary, destroy, ordinaryMode };
  })();

  /* ------------------------------------------------------------------ *
   * KEYBOARD
   * ------------------------------------------------------------------ */
  function onKey(e) {
    if (keyCapture) { keyCapture(e); return; }
    const combo = comboFromEvent(e);
    const typing = isTyping(e.target);
    if (!(typing && !e.altKey && !e.ctrlKey && !e.metaKey)) {
      for (const [k, c] of Object.entries(cfg.keys)) {
        if (c && c === combo && KEY_ACTIONS[k]) {
          if (e.repeat && k !== 'faster' && k !== 'slower') return;
          e.preventDefault(); e.stopPropagation(); KEY_ACTIONS[k][1](); return;
        }
      }
    }
    if (e.key === 'Escape' && mjolnir.isOpen()) mjolnir.close();
    eggs.onKey(e);
  }

  /* ------------------------------------------------------------------ *
   * ORCHESTRATION — one debounced, scoped observer; idempotent sync()
   * ------------------------------------------------------------------ */
  function syncAll() {
    styles.keepLast();
    brand.sync();
    orrery.sync();
    storm.sync();
    hero.sync();
    plaque.sync();
    sorrow.sync();
    mjolnir.sync();
    companion.sync();
    watch.sync();
    feed.run();
    eggs.sync();
    if (companion.el) eggs.sawStyle('chibi');
    if ($('#tn-hero .tn-rig[class*="tn-rig--mcu"]')) eggs.sawStyle('cinematic');
    if ($('#tn-hero .tn-rig--comic-thor')) eggs.sawStyle('comic');
    if (router.page === 'shorts' && cfg.shortsMode === 'redirect') { const id = vidFromHref(location.href); if (id) location.replace('/watch?v=' + encodeURIComponent(id)); }
  }
  const scheduleSync = (() => {
    let pending = false;
    return () => { if (pending) return; pending = true; setTimeout(() => idle(() => { pending = false; try { syncAll(); } catch (e) { console.error('[Nine Realms] sync', e); } }), 200); };
  })();
  function isOurs(n) { return n.nodeType === 1 && ((n.id && n.id.startsWith('tn-')) || (typeof n.className === 'string' && n.className.startsWith('tn-'))); }
  function observe() {
    const target = $('ytd-app') || doc.body;
    const mo = new MutationObserver((records) => {
      for (const r of records) {
        const t = r.target;
        if (t.nodeType === 1 && (t.closest('#movie_player, [id^="tn-"]') || t.matches('yt-formatted-string, span, #tn-console *'))) continue;
        for (const n of r.addedNodes) if (n.nodeType === 1 && !isOurs(n)) { scheduleSync(); return; }
      }
    });
    mo.observe(target, { childList: true, subtree: true });
    life.add(() => mo.disconnect());
  }
  function searchEggs() {
    if (router.page !== 'search' || !cfg.eggs) return;
    const q = (new URLSearchParams(location.search).get('search_query') || '').toLowerCase();
    if (/journey\s+into\s+mystery\s*(#|no\.?\s*)?83\b/.test(q) && !root.classList.contains('tn-silver')) eggs.jim83();
    if (/\bthor\s*(#|no\.?\s*)?337\b/.test(q) && !root.classList.contains('tn-skyforge')) eggs.bill337();
  }

  function start() {
    if (localStorage.getItem(RECOVERY_KEY) === '1') { recovery.ordinaryMode(); return; }
    applyConfig();
    styles.inject();
    boot.run();
    const ready = () => {
      router.update();
      styles.dedupe(); setTimeout(styles.dedupe, 1500);
      watch.init(); chip.init();
      window.addEventListener('keydown', onKey, true);
      doc.addEventListener('yt-navigate-start', (e) => { const u = e.detail && e.detail.url; bifrost.start(u || ''); chip.hide(); });
      const onFs = () => root.classList.toggle('tn-fs', !!(doc.fullscreenElement || doc.webkitFullscreenElement));
      doc.addEventListener('fullscreenchange', onFs); doc.addEventListener('webkitfullscreenchange', onFs); onFs();
      doc.addEventListener('yt-navigate-finish', () => { router.update(); bifrost.arrive(); syncAll(); setTimeout(scheduleSync, 700); searchEggs(); eggs.mischief(); eggs.goats(); });
      doc.addEventListener('yt-page-data-updated', () => { router.update(); scheduleSync(); });
      window.addEventListener('popstate', () => { router.update(); scheduleSync(); });
      window.addEventListener('offline', () => { companion.mood('sad', 10000); raven.show({ kicker: 'The Bifrost is closed', title: 'You are offline', body: 'The archive will reopen when the connection returns.', art: 'chibi-sad', ms: 6000 }); });
      window.addEventListener('online', () => raven.show({ kicker: 'The Bifrost reopens', title: 'Back online', ms: 2500 }));
      on('config', scheduleSync);
      on('config:user', (p) => { if ('env' in p) storm.strike(); });
      mqReduce.addEventListener && mqReduce.addEventListener('change', () => { applyConfig(); emit('config', {}); });
      syncAll();
      observe();
      odinsleep.restore();
      searchEggs();
      boot.ready();
      setTimeout(() => onboarding.show(), 2600);
      // YouTube builds parts of the shell lazily; a short safety net, then the observer carries on alone.
      let n = 0; const iv = setInterval(() => { scheduleSync(); if (++n > 8) clearInterval(iv); }, 800);
      console.info('%c THE NINE REALMS ' + VERSION + ' %c the Bifrost is open ', 'background:#C4A36B;color:#080D16;font-weight:700', 'background:#101B2B;color:#83C9F4');
    };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ready, { once: true }); else ready();
  }
  start();
});
})();
