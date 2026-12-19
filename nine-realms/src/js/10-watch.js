
  /* ------------------------------------------------------------------ *
   * HLIDSKJALF — the watch page. The video's own pixels are never tinted
   * or covered; everything here lives around it.
   * ------------------------------------------------------------------ */
  const watch = (() => {
    let vid = null, appliedFor = '', theaterFor = '', rateGuard = 0, lastRecent = 0, adSeen = '';
    let bar, marksWrap, chipsWrap, composer, noteIn, catSel, dirty = false;
    const player = () => $('#movie_player');
    const video = () => $('#movie_player video.html5-main-video, #movie_player video');
    const isAd = () => { const p = player(); return !!(p && p.classList.contains('ad-showing')); };
    const currentId = () => (router.page === 'watch' ? new URLSearchParams(location.search).get('v') : null);
    function meta() {
      const tEl = $('ytd-watch-metadata #title h1, ytd-watch-metadata h1');
      const cEl = $('ytd-watch-metadata ytd-channel-name a, #owner ytd-channel-name a');
      return { id: currentId(), title: (tEl && tEl.textContent || doc.title.replace(/ - YouTube$/, '')).trim(), ch: (cEl && cEl.textContent || '').trim() };
    }
    const presets = () => (cfg.speedPresets || '').split(/[,\s]+/).map(Number).filter((x) => x >= .25 && x <= 4).slice(0, 8);
    function applyPrefs() {
      const id = currentId(); const v = video(); const p = player();
      if (!id || !v || isAd() || appliedFor === id) return;
      appliedFor = id;
      if (cfg.rememberSpeed && cfg.speed && Math.abs(v.playbackRate - cfg.speed) > .01) { rateGuard = Date.now(); v.playbackRate = cfg.speed; }
      if (cfg.autoTheater && theaterFor !== id) { theaterFor = id; const f = $('ytd-watch-flexy'); if (f && !f.hasAttribute('theater')) { const b = $('.ytp-size-button'); b && b.click(); } }
    }
    function setSpeed(r) {
      r = clamp(Math.round(r * 100) / 100, .25, 4);
      const v = video(); if (!v) return;
      rateGuard = Date.now(); v.playbackRate = r;
      if (cfg.rememberSpeed) setCfg({ speed: r }, { silent: true });
      raven.show({ kicker: 'Tempo', title: `${r}× speed`, ms: 1100, art: 'raven' });
      renderBar();
    }
    // --- media events, captured once at document level ---
    function onMedia(e) {
      const v = e.target;
      if (!(v instanceof HTMLVideoElement) || !v.closest('#movie_player, #shorts-player')) return;
      const onWatch = router.page === 'watch';
      if (isAd()) { if (e.type === 'playing' && adSeen !== currentId()) { adSeen = currentId(); if (Math.random() < .3) companion.notice('ad'); } return; }
      switch (e.type) {
        case 'loadedmetadata': case 'playing':
          applyPrefs(); renderMarks();
          if (e.type === 'playing') { storm.setQuiet(onWatch); companion.onPlayState(onWatch); if (onWatch && Math.random() < .25) companion.notice('video'); }
          break;
        case 'pause': storm.setQuiet(false); companion.onPlayState(false); remember(v, true); break;
        case 'timeupdate': if (onWatch && performance.now() - lastRecent > 10000) remember(v); break;
        case 'ratechange': if (Date.now() - rateGuard > 600 && cfg.rememberSpeed && onWatch) setCfg({ speed: v.playbackRate }, { silent: true }); renderBar(); break;
        case 'durationchange': renderMarks(); break;
        case 'ended':
          storm.setQuiet(false); companion.onPlayState(false); remember(v, true);
          if (!onWatch) return;
          if (odinsleep.onEnded()) return;
          if (playlistFinished()) { companion.notice('celebrate'); eggs.achieve('saga'); }
          if (cfg.queueAutoplay && archives.queue().some((x) => x.id !== currentId())) queueCountdown();
          else if (archives.queue().length === 0) archives.playNext(true); // closes a queue run (Skurge)
          break;
      }
    }
    function remember(v, force) {
      const m = meta(); if (!m.id) return;
      lastRecent = performance.now();
      data.touchRecent({ id: m.id, title: m.title, ch: m.ch, t: v.currentTime || 0, d: isFinite(v.duration) ? v.duration : 0 });
    }
    function playlistFinished() {
      const panel = $('ytd-playlist-panel-renderer:not([hidden]) #publisher-container, ytd-playlist-panel-renderer #index-message');
      const txt = panel && panel.textContent || '';
      const m = txt.match(/(\d+)\s*\/\s*(\d+)/);
      return !!(m && +m[1] === +m[2] && +m[2] > 1);
    }
    function queueCountdown() {
      const next = archives.queue().find((x) => x.id !== currentId()); if (!next) return;
      let n = 5;
      const v = video(); v && v.pause && v.pause();
      const card = raven.show({ kicker: 'The Royal Queue', title: next.title || next.id, body: `Next in ${n}s…`, ms: 0, art: 'chibi-point',
        actions: [{ label: 'Play now', primary: true, run: () => { clearInterval(iv); archives.playNext(true); } }, { label: 'Stay here', run: () => clearInterval(iv) }] });
      const iv = setInterval(() => {
        n--; const b = card && card.querySelector('.tn-raven-card__body'); if (b) b.textContent = `Next in ${n}s…`;
        if (n <= 0) { clearInterval(iv); card && card.close(); archives.playNext(true); }
      }, 1000);
      const off = on('page', () => { clearInterval(iv); off(); card && card.close(); });
    }
    // --- the console beneath the player ---
    function buildBar() {
      marksWrap = h('div', { class: 'tn-console__marks' });
      chipsWrap = h('div', { class: 'tn-console__speeds', role: 'group', 'aria-label': 'Playback speed' });
      noteIn = h('input', { class: 'tn-input', placeholder: 'Inscribe a note at this moment…', 'aria-label': 'Note text', maxlength: '800' });
      catSel = h('select', { class: 'tn-select tn-select--sm', 'aria-label': 'Category' }, h('option', { value: '', text: 'No category' }));
      noteIn.addEventListener('input', () => { dirty = !!noteIn.value.trim(); });
      noteIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); saveNote(); } else if (e.key === 'Escape') { e.preventDefault(); closeComposer(); } });
      composer = h('div', { class: 'tn-console__composer', hidden: true },
        h('span', { class: 'tn-console__at' }), noteIn, catSel,
        h('button', { type: 'button', class: 'tn-btn tn-btn--gold tn-btn--sm', text: 'Inscribe', onclick: saveNote }),
        h('button', { type: 'button', class: 'tn-btn tn-btn--ghost tn-btn--sm', text: 'Cancel', onclick: closeComposer }));
      const b = (label, icon, run, title) => h('button', { type: 'button', class: 'tn-console__btn', title: title || label, onclick: run }, ICONS[icon](), h('span', { text: label }));
      bar = h('div', { id: 'tn-console', role: 'toolbar', 'aria-label': 'Hlidskjalf console' },
        h('div', { class: 'tn-console__row' },
          h('span', { class: 'tn-console__seat' }, h('span', { class: 'tn-inscr', text: 'Hlidskjalf' })),
          chipsWrap,
          h('span', { class: 'tn-console__sep' }),
          b('Note', 'note', () => openComposer(), 'Inscribe a note at this moment (Alt+N)'),
          b('Bookmark', 'bookmark', () => bookmark(), 'Bookmark this moment (Alt+B)'),
          b('Archive', 'archives', () => archives.choose(meta()), 'Place in a collection or the queue (Alt+Q)'),
          b('Ginnungagap', 'void', () => toggleCinema(), 'Cinema mode (Alt+C)'),
          b('Odinsleep', 'moon', () => odinsleep.menu(), 'Sleep timer (Alt+Z)')),
        composer, marksWrap);
    }
    function renderBar() {
      if (!bar) return;
      const v = video(); const cur = v ? v.playbackRate : 1;
      chipsWrap.textContent = '';
      for (const r of presets()) chipsWrap.append(h('button', { type: 'button', class: 'tn-chip', 'aria-pressed': String(Math.abs(cur - r) < .01), text: r + '×', onclick: () => setSpeed(r) }));
      const id = currentId(); const ns = id ? data.notesFor(id) : [];
      marksWrap.textContent = '';
      for (const n of ns) marksWrap.append(h('button', { type: 'button', class: 'tn-mark tn-mark--' + n.kind, title: n.text || 'Bookmark', onclick: () => { const vv = video(); if (vv) vv.currentTime = n.t; } }, h('b', { text: fmtTime(n.t) }), n.text ? h('span', { text: n.text.length > 48 ? n.text.slice(0, 46) + '…' : n.text }) : h('span', { text: 'Bookmark' })));
      bar.classList.toggle('has-marks', ns.length > 0);
    }
    function openComposer() {
      if (router.page !== 'watch') return;
      ensureBar();
      if (!bar) return;
      const v = video(); const t = v ? v.currentTime : 0;
      composer.hidden = false; composer.dataset.t = String(t);
      composer.querySelector('.tn-console__at').textContent = fmtTime(t);
      catSel.textContent = ''; catSel.append(h('option', { value: '', text: 'No category' }), ...data.cats().map((c) => h('option', { value: c, text: c })));
      noteIn.focus();
    }
    function closeComposer() { if (!composer) return; composer.hidden = true; noteIn.value = ''; dirty = false; }
    function saveNote() {
      const text = noteIn.value.trim(); if (!text) { closeComposer(); return; }
      const m = meta(); data.addNote({ vid: m.id, title: m.title, ch: m.ch, t: +composer.dataset.t || 0, text, cat: catSel.value, kind: 'note' });
      closeComposer(); eggs.achieve('mimir');
      raven.show({ kicker: 'The Book of the Odinson', title: 'Inscribed', body: `${fmtTime(+composer.dataset.t || 0)} — ${text.slice(0, 80)}`, ms: 2400 });
    }
    function bookmark() {
      const v = video(); const m = meta(); if (!m.id || !v) { book.open(); return; }
      data.addNote({ vid: m.id, title: m.title, ch: m.ch, t: v.currentTime, kind: 'bookmark' });
      raven.show({ kicker: 'Bookmarked', title: `${fmtTime(v.currentTime)} — ${m.title.slice(0, 60)}`, ms: 2000 });
    }
    /** note-shaped ticks on the progress bar */
    function renderMarks() {
      $$('.tn-pmark').forEach((x) => x.remove());
      if (!cfg.progressMarks || router.page !== 'watch') return;
      const v = video(); const host = $('#movie_player .ytp-progress-bar');
      if (!v || !host || !isFinite(v.duration) || !v.duration) return;
      for (const n of data.notesFor(currentId())) host.append(h('div', { class: 'tn-pmark tn-pmark--' + n.kind, style: { left: (n.t / v.duration * 100) + '%' }, title: n.text || 'Bookmark' }));
    }
    function ensureBar() {
      if (!eff().console) { bar && bar.remove(); return; }
      const below = $('ytd-watch-flexy #below');
      if (!below) return;
      if (!bar) buildBar();
      if (below.firstElementChild !== bar) below.prepend(bar);
      renderBar();
    }
    /** Protect an unfinished note from accidental navigation. */
    function guard(e) {
      if (!dirty || !cfg.guardNotes) return;
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || bar && bar.contains(a)) return;
      if (!confirm('You have an unfinished note. Leave this video and discard it?')) { e.preventDefault(); e.stopImmediatePropagation(); }
      else dirty = false;
    }
    function sync() {
      const id = currentId();
      if (router.page !== 'watch') { bar && bar.remove(); storm.setQuiet(false); if (dirty) closeComposer(); return; }
      if (vid !== id) { vid = id; appliedFor = ''; closeComposer(); }
      applyPrefs(); ensureBar(); renderMarks();
    }
    function init() {
      for (const t of ['loadedmetadata', 'playing', 'pause', 'timeupdate', 'ratechange', 'ended', 'durationchange']) doc.addEventListener(t, onMedia, true);
      doc.addEventListener('click', guard, true);
      window.addEventListener('beforeunload', (e) => { if (dirty && cfg.guardNotes) { e.preventDefault(); e.returnValue = ''; } });
      on('notes', () => { renderBar(); renderMarks(); });
      on('config', (p) => { if ('speedPresets' in p || 'console' in p) { ensureBar(); } if ('progressMarks' in p) renderMarks(); });
      doc.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('like-button-view-model button, #segmented-like-button button'); if (b && b.getAttribute('aria-pressed') === 'false') companion.notice('like'); }, true);
    }
    return { sync, init, setSpeed, video, meta, currentId, openComposer, bookmark, presets };
  })();

  function toggleCinema() {
    const turningOn = !cfg.cinema;
    stormbreakerFx(turningOn ? 'Ginnungagap' : '', () => {
      setCfg({ cinema: turningOn });
      if (turningOn && router.page !== 'watch') raven.show({ kicker: 'Ginnungagap', title: 'Cinema mode is on', body: 'It takes hold on any video page: all but the picture falls into the void.', ms: 3200 });
    });
  }
  function toggleCasket() {
    const onNow = !cfg.casket;
    setCfg({ casket: onNow });
    raven.show({ kicker: 'Casket of Ancient Winters', title: onNow ? 'All distraction is frozen' : 'The thaw', body: onNow ? 'Comments, recommendations, Shorts, end cards and the companion are hidden; the storm is calm. Press Alt+X again to thaw.' : 'Everything returns as it was.', art: onNow ? 'raven' : 'raven', ms: 3600 });
    if (onNow) eggs.achieve('casket');
  }

  /* ------------------------------------------------------------------ *
   * ODINSLEEP — a sleep timer: after this video, after N minutes, or at
   * a time. The volume eases down over eight seconds, then it pauses.
   * ------------------------------------------------------------------ */
  const odinsleep = (() => {
    let timer = 0, pill, mode = null; // mode: {kind:'end'} | {kind:'at', at:ms}
    function restore() { try { const m = JSON.parse(session.get('odinsleep') || 'null'); if (m && (m.kind === 'end' || m.at > Date.now())) arm(m, true); } catch { } }
    function arm(m, quiet) {
      cancel(true); mode = m; session.set('odinsleep', JSON.stringify(m));
      if (m.kind === 'at') timer = setTimeout(sleep, m.at - Date.now());
      showPill();
      quiet || raven.show({ kicker: 'Odinsleep', title: m.kind === 'end' ? 'The realm sleeps when this video ends' : `The realm sleeps at ${new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`, art: 'raven', ms: 2800 });
      eggs.achieve('odinsleep');
    }
    function cancel(silent) { clearTimeout(timer); timer = 0; mode = null; session.set('odinsleep', 'null'); pill && pill.remove(); pill = null; silent || raven.show({ kicker: 'Odinsleep', title: 'Timer cancelled', ms: 1600 }); }
    function showPill() {
      pill && pill.remove();
      if (!mode || !doc.body) return;
      const label = mode.kind === 'end' ? 'after this video' : 'at ' + new Date(mode.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      pill = h('div', { id: 'tn-sleep-pill' }, GLYPH.eye(true), h('span', { text: `Odinsleep ${label}` }), h('button', { type: 'button', class: 'tn-iconbtn', 'aria-label': 'Cancel Odinsleep', onclick: () => cancel() }, ICONS.x()));
      doc.body.append(pill);
    }
    function onEnded() { if (mode && mode.kind === 'end') { sleep(); return true; } return false; }
    function sleep() {
      const v = watch.video(); cancel(true);
      const finish = () => {
        if (v) { v.pause(); }
        const veil = h('div', { id: 'tn-odinsleep', role: 'dialog', 'aria-label': 'Odinsleep' },
          h('div', { class: 'tn-odinsleep__eye' }, GLYPH.eye(true)),
          h('div', { class: 'tn-odinsleep__title', text: 'Odinsleep' }),
          h('p', { text: 'The All-Father’s sleep has taken the realm. Playback is paused. Rest well.' }),
          h('button', { type: 'button', class: 'tn-btn tn-btn--gold', 'data-tn-focus': '', text: 'Wake', onclick: () => veil.remove() }));
        doc.body.append(veil); veil.querySelector('button').focus();
        companion.mood('rest');
      };
      if (v && !v.paused) {
        const start = v.volume, t0 = performance.now();
        const step = () => { const k = Math.min(1, (performance.now() - t0) / 8000); v.volume = start * (1 - k); if (k < 1 && !v.paused) requestAnimationFrame(step); else { finish(); v.volume = start; } };
        requestAnimationFrame(step);
      } else finish();
    }
    const m = modal({
      id: 'tn-sleep-root', label: 'Odinsleep timer', kind: 'dialog', cls: 'tn-sleepdlg',
      build: () => {
        const at = h('input', { class: 'tn-input', type: 'time', 'aria-label': 'Sleep at time' });
        const btn = (label, run) => h('button', { type: 'button', class: 'tn-btn', text: label, onclick: () => { run(); m.close(); } });
        return h('div', null,
          h('div', { class: 'tn-modal__head' }, h('div', null, h('div', { class: 'tn-inscr', text: 'Sleep timer' }), h('h2', { class: 'tn-modal__title', text: 'Odinsleep' })), h('button', { type: 'button', class: 'tn-iconbtn', 'aria-label': 'Close', onclick: () => m.close() }, ICONS.x())),
          h('p', { class: 'tn-muted', text: 'When the time comes, the volume eases down and the video pauses.' }),
          h('div', { class: 'tn-sleepdlg__grid' },
            btn('After this video', () => arm({ kind: 'end' })),
            [15, 30, 45, 60, 90].map((n) => btn(`In ${n} minutes`, () => arm({ kind: 'at', at: Date.now() + n * 60000 })))),
          h('div', { class: 'tn-sleepdlg__at' }, h('label', { text: 'At a set time' }), at, h('button', { type: 'button', class: 'tn-btn tn-btn--gold', text: 'Set', onclick: () => {
            if (!at.value) return; const [hh, mm] = at.value.split(':').map(Number); const d = new Date(); d.setHours(hh, mm, 0, 0); if (d < new Date()) d.setDate(d.getDate() + 1);
            arm({ kind: 'at', at: d.getTime() }); m.close(); } })),
          mode ? h('button', { type: 'button', class: 'tn-btn tn-btn--danger', text: 'Cancel the current timer', onclick: () => { cancel(); m.close(); } }) : null);
      },
    });
    return { restore, onEnded, menu: () => { m.rebuild(); m.open(); }, get active() { return !!mode; }, arm, cancel, pill: showPill };
  })();
