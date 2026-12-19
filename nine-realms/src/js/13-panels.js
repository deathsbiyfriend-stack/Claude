
  /* ------------------------------------------------------------------ *
   * THE ALL-FATHER'S COUNCIL — every setting, export/import, recovery
   * ------------------------------------------------------------------ */
  const KEY_ACTIONS = {
    sight: ['Heimdall’s Sight (search & commands)', () => sight.toggle()],
    council: ['The All-Father’s Council', () => council.toggle()],
    book: ['The Book of the Odinson', () => book.toggle()],
    map: ['Yggdrasil — map of the realms', () => yggdrasil.toggle()],
    note: ['Inscribe a note at this moment', () => watch.openComposer()],
    bookmark: ['Bookmark this moment', () => watch.bookmark()],
    archive: ['Place this / hovered video in the Archives', () => { const it = router.page === 'watch' ? watch.meta() : chip.current(); it && it.id && archives.choose(it); }],
    next: ['Play next in the Royal Queue', () => archives.playNext()],
    cinema: ['Ginnungagap (cinema mode)', () => toggleCinema()],
    casket: ['Casket of Ancient Winters (distraction-free)', () => toggleCasket()],
    odinsleep: ['Odinsleep timer', () => odinsleep.menu()],
    art: ['Show / hide character art', () => setCfg({ art: !cfg.art })],
    faster: ['Speed +0.25×', () => { const v = watch.video(); v && watch.setSpeed(v.playbackRate + .25); }],
    slower: ['Speed −0.25×', () => { const v = watch.video(); v && watch.setSpeed(v.playbackRate - .25); }],
    ordinary: ['Ordinary YouTube (recovery) — on / off', () => recovery.toggleOrdinary()],
  };
  function comboFromEvent(e) { const p = []; if (e.ctrlKey) p.push('Ctrl'); if (e.altKey) p.push('Alt'); if (e.shiftKey) p.push('Shift'); if (e.metaKey) p.push('Meta'); p.push(e.code); return p.join('+'); }
  function keyLabel(combo) {
    if (!combo) return '—';
    return combo.split('+').map((p) => ({ Alt: isMac ? '⌥' : 'Alt', Meta: isMac ? '⌘' : 'Win', Ctrl: isMac ? '⌃' : 'Ctrl', Shift: isMac ? '⇧' : 'Shift' }[p] || p.replace(/^Key/, '').replace(/^Digit/, '').replace('Period', '.').replace('Comma', ',').replace('Slash', '/'))).join(isMac ? '' : '+');
  }
  let keyCapture = null;

  const council = (() => {
    let current = 'realm', statusEl, panes = {}, tabsEl = {};
    const status = (m) => { if (statusEl) statusEl.textContent = m; };
    ctl.setStatus(status);
    const { sw, seg, range, select, text, section, row } = ctl;
    function realmCards() {
      const wrap = h('div', { class: 'tn-realms', role: 'radiogroup', 'aria-label': 'Environment' });
      const paint = () => {
        wrap.textContent = '';
        for (const [k, E] of Object.entries(ENVS)) {
          const avail = envAvailable(k);
          wrap.append(h('button', { type: 'button', role: 'radio', class: 'tn-realm-card', 'data-env': k, 'aria-checked': String(cfg.env === k), disabled: avail ? null : true,
            onclick: () => { if (avail && cfg.env !== k) eggs.setRealm(k); } },
          h('span', { class: 'tn-realm-card__swatch', 'data-env': k, 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
          h('b', { text: avail ? E.name : 'Sealed' }), h('small', { text: avail ? E.sub : (k === 'king' ? 'Prove worthy, many times over.' : 'Only a name can open it.') })));
        }
      };
      paint(); on('config', paint); on('unlocks', paint);
      return wrap;
    }
    function paneRealm() {
      return [
        section('Environment', realmCards()),
        section('The Living Storm',
          sw('storm', 'Living Storm', 'WebGL clouds, distant worlds and Uru motes behind the page.'),
          seg('stormLevel', 'Intensity', [['calm', 'Calm'], ['atmospheric', 'Atmospheric'], ['cinematic', 'Cinematic']]),
          sw('lightning', 'Lightning', 'Soft light inside the clouds. Rare, slow to rise and fall; never strobes.'),
          seg('lightningRate', 'Lightning frequency', [['rare', 'Rare (~40 s)'], ['normal', 'Normal (~15 s)']]),
          sw('stormQuiet', 'Quiet while a video plays', 'Darkens and stops the storm during playback; wakes when you pause.'),
          seg('perf', 'Performance', Object.entries(PERF).map(([k, p]) => [k, p.name]), (PERF[cfg.perf] || PERF.balanced).note),
          seg('fps', 'Frame cap', [[20, '20'], [30, '30'], [60, '60']]),
          sw('orrery', 'Observatory mechanisms', 'Slow brass rings turning behind the masthead.')),
        section('Passage',
          sw('bifrost', 'Bifrost transitions', 'A brief refracted sweep when you move between sections.'),
          sw('realmNames', 'Realm names', 'Show realm identities alongside the ordinary labels.'),
          sw('boot', 'Opening sequence', 'Once per browser session; any key or click skips it.'),
          select('bootVariant', 'Opening variant', [['auto', 'By the day'], ['emblem', 'The emblem'], ['stormbreaker', 'Stormbreaker'], ['yggdrasil', 'Yggdrasil'], ['odinsleep', 'Odinsleep'], ['comic', 'Vintage comic']]),
          range('grain', 'Vellum grain', 0, .2, .01, (v) => Math.round(v * 100) + '%')),
      ];
    }
    function paneCharacters() {
      return [
        section('Artwork',
          sw('art', 'Character art', 'All illustrations. With this off, the design system remains.'),
          sw('hero', 'Asgard homepage composition'),
          select('heroArt', 'Homepage figure', [['auto', 'By realm'], ['mcu-carry', 'Carrying Stormbreaker'], ['mcu-raise', 'Raising Stormbreaker'], ['mcu-fly', 'In flight'], ['comic-thor', 'Comic (GuiPalomino)']]),
          sw('comicBackdrop', 'Comic panels behind the Council header'),
          text('assetBase', 'Asset base URL (optional, advanced)', 'Load the art from your own hosted copy of dist/assets/ instead of the embedded copy. https only; leave empty for the embedded art.', 'https://example.com/nine-realms/assets/', false)),
        section('Weapons',
          sw('launcher', 'Mjolnir launcher', 'The command hammer in the lower-left corner.'),
          sw('worthy', 'Worthiness test', 'Very occasionally Mjolnir slides aside as the pointer nears. Never on keyboard focus; it still opens.'),
          sw('stormbreaker', 'Stormbreaker sequences', 'For cinema mode, realm changes and the map.')),
        section('The companion',
          sw('companion', 'Chibi companion'),
          sw('companionAnim', 'Animate the companion'),
          seg('dialogue', 'Dialogue', [['off', 'Silent'], ['rare', 'Rare'], ['sometimes', 'Sometimes'], ['chatty', 'Chatty']]),
          range('companionSize', 'Size', .7, 1.4, .05, (v) => Math.round(v * 100) + '%'),
          seg('companionSide', 'Placement', [['left', 'Left'], ['right', 'Right']], 'Drag him sideways along the bottom to fine-tune.'),
          row('Introduction', 'Show the first-run tour again.', h('button', { type: 'button', class: 'tn-btn tn-btn--sm', text: 'Replay', onclick: () => { close(); onboarding.restart(); } }))),
      ];
    }
    function paneMidgard() {
      return [
        section('Layout',
          seg('cols', 'Columns on Home', [[0, 'Auto'], [3, '3'], [4, '4'], [5, '5'], [6, '6']]),
          range('thumbScale', 'Hover lift', 1, 1.08, .005, (v) => Math.round((v - 1) * 1000) / 10 + '%')),
        section('What you are shown',
          seg('filter', 'The Warriors Three', [['', 'None'], ['fandral', 'Fandral'], ['hogun', 'Hogun'], ['volstagg', 'Volstagg']], 'Local keyword and length rules; their exact words are listed above the feed.'),
          sw('hideHomeFeed', 'Hide Home recommendations', 'Home keeps the Asgard composition, search and your tools.'),
          sw('hideRelated', 'Hide recommendations beside videos'),
          sw('hideShorts', 'Hide Shorts shelves'),
          seg('shortsMode', 'Opening a Short', [['show', 'As a Short'], ['redirect', 'As a normal video']]),
          sw('hoverChip', 'Hover actions on videos', 'Archive, queue or mute from any thumbnail.')),
        section('Muted channels', text('muteChannels', 'One channel name per line', 'Their videos are hidden wherever they appear.', 'Channel name')),
      ];
    }
    function paneViewing() {
      return [
        section('Playback',
          sw('rememberSpeed', 'Remember speed'),
          text('speedPresets', 'Speed presets', 'Comma-separated, shown under the player.', '1, 1.25, 1.5, 2', false),
          sw('autoTheater', 'Open videos in theater mode'),
          sw('queueAutoplay', 'Continue through the Royal Queue')),
        section('Around the picture',
          sw('console', 'Hlidskjalf console under the player'),
          sw('progressMarks', 'Show notes on the progress bar'),
          sw('cinema', 'Ginnungagap (cinema mode)', 'Everything but the video falls into darkness. The picture itself is never altered.'),
          range('cinemaDim', 'Depth of the void', .5, .97, .01, (v) => Math.round(v * 100) + '%'),
          sw('hideComments', 'Hide comments'), sw('hideEndcards', 'Hide end-screen cards')),
        section('Presets',
          row('Casket of Ancient Winters', 'One switch for distraction-free viewing; restores everything when closed.', h('button', { type: 'button', class: 'tn-btn tn-btn--sm' + (cfg.casket ? ' tn-btn--gold' : ''), text: cfg.casket ? 'Thaw' : 'Open', onclick: (e) => { toggleCasket(); e.currentTarget.textContent = cfg.casket ? 'Thaw' : 'Open'; } })),
          sw('guardNotes', 'Protect unfinished notes', 'Asks before leaving a video while a note is half-written.')),
      ];
    }
    function paneAccess() {
      return [
        section('Motion',
          seg('motion', 'Motion', [['auto', 'Follow system'], ['full', 'Full'], ['reduced', 'Reduced'], ['off', 'Off']], 'Reduced and Off stop the storm, transitions and character animation.')),
        section('Reading',
          sw('plainType', 'Plain lettering', 'Replace ornamental inscription type with plain sans-serif everywhere.'),
          sw('contrast', 'Higher contrast', 'Brighter secondary text, no grain, stronger outlines.')),
        section('Keyboard', paneKeysInner()),
      ];
    }
    function paneKeysInner() {
      const list = h('div', { class: 'tn-keys' });
      const paint = () => {
        list.textContent = '';
        for (const [k, [label]] of Object.entries(KEY_ACTIONS)) {
          const b = h('button', { type: 'button', class: 'tn-kbd tn-kbd--btn', text: keyLabel(cfg.keys[k]), 'aria-label': `Shortcut for ${label}: ${keyLabel(cfg.keys[k])}. Press to change.` });
          b.addEventListener('click', () => {
            b.textContent = 'Press keys…'; b.classList.add('is-capturing');
            keyCapture = (e) => {
              e.preventDefault(); e.stopPropagation();
              if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
              keyCapture = null; b.classList.remove('is-capturing');
              if (e.key === 'Escape') { paint(); return; }
              const combo = e.key === 'Backspace' ? '' : comboFromEvent(e);
              setCfg({ keys: { ...cfg.keys, [k]: combo } }); paint();
            };
          });
          list.append(h('div', { class: 'tn-keys__row' }, h('span', { text: label }), b));
        }
        list.append(h('div', { class: 'tn-keys__foot' }, h('span', { class: 'tn-muted', text: 'Backspace clears a shortcut, Esc cancels. YouTube’s own keys keep working.' }), h('button', { type: 'button', class: 'tn-btn tn-btn--sm tn-btn--ghost', text: 'Restore defaults', onclick: () => { setCfg({ keys: { ...DEFAULT_KEYS } }); paint(); } })));
      };
      paint();
      return list;
    }
    function paneWorthiness() {
      const wrap = h('div');
      const paint = () => {
        const g = eggs.got(); const n = Object.keys(g).length;
        wrap.textContent = '';
        append(wrap, [
          h('p', { class: 'tn-muted', text: `${n} of ${Object.keys(ACH).length}. These are cosmetic. None is earned by watching more — only by exploring.` }),
          h('ul', { class: 'tn-ach' }, Object.entries(ACH).map(([id, [title, body, secret]]) => h('li', { class: 'tn-ach__item' + (g[id] ? ' is-got' : '') },
            h('span', { class: 'tn-ach__mark', 'aria-hidden': 'true' }, g[id] ? emblem() : null),
            h('div', null, h('b', { text: g[id] || !secret ? title : 'Undiscovered' }), h('small', { text: g[id] ? `${body} · ${fmtDate(g[id])}` : secret ? 'A secret of the realms.' : body })))))]);
      };
      paint(); on('worthiness', paint);
      return [section('Worthiness', wrap)];
    }
    function paneSecrets() {
      return [
        section('Secrets',
          sw('eggs', 'Easter eggs', 'Hidden things in the realms. They are discovered, not announced.'),
          sw('mischief', 'Loki’s mischief', 'Rare, brief and cosmetic. Never touches settings, playback or navigation.'),
          sw('ravens', 'Ravens carry notices', 'Animated Huginn and Muninn on notifications.'),
          sw('sfx', 'Sound effects', 'Only ever for the rarest secrets. Off by default.'),
          sw('spoilers', 'Unseal every realm', 'Make all eight environments selectable without finding them.')),
        section('The lore', h('p', { class: 'tn-muted', text: 'The companion document LORE.md (in the project folder) explains every reference, separating the comics from the films.' })),
      ];
    }
    function paneRecovery() {
      const confirmIn = h('input', { class: 'tn-input', placeholder: 'Type DESTROYER to confirm', 'aria-label': 'Type DESTROYER to confirm the reset' });
      const destroyBtn = h('button', { type: 'button', class: 'tn-btn tn-btn--danger', text: 'Wake the Destroyer', disabled: true, onclick: () => recovery.destroy() });
      confirmIn.addEventListener('input', () => { destroyBtn.disabled = confirmIn.value.trim() !== 'DESTROYER'; });
      return [
        section('Your records',
          row('Export', 'Settings, notes, bookmarks, Mimir’s Well, collections, queue, Worthiness — one JSON file.', h('button', { type: 'button', class: 'tn-btn tn-btn--sm', text: 'Export', onclick: exportAll })),
          row('Import', 'Restore from an exported file (replaces what is here).', h('button', { type: 'button', class: 'tn-btn tn-btn--sm', text: 'Import…', onclick: importAll })),
          row('Reset settings only', 'Your notes and collections are kept.', h('button', { type: 'button', class: 'tn-btn tn-btn--sm tn-btn--ghost', text: 'Reset settings', onclick: () => { if (confirm('Restore every setting to its default? Notes and collections are kept.')) { setCfg({ ...DEFAULTS, keys: { ...DEFAULT_KEYS } }); status('Settings restored.'); } } }))),
        section('Ordinary YouTube',
          row('Return to ordinary YouTube', `Removes every style and effect until you switch back (${keyLabel(cfg.keys.ordinary)}). Data is kept.`, h('button', { type: 'button', class: 'tn-btn tn-btn--sm', text: 'Go ordinary', onclick: () => recovery.toggleOrdinary() })),
          h('p', { class: 'tn-muted', text: 'Safe mode for a single page: add ?tn-safe to any YouTube address (or #tn-safe). The userscript then does nothing at all on that load. Disabling the script in Tampermonkey and the style in Stylus always restores YouTube completely.' })),
        section('The Destroyer',
          h('p', { class: 'tn-muted', text: 'Emergency reset. Erases every Nine Realms setting and record from this browser and reloads. YouTube’s own data is never touched.' }),
          h('div', { class: 'tn-destroyer' }, eff().art ? crackedHammer('tn-destroyer__art') : null, confirmIn, destroyBtn)),
        section('Diagnostics', h('pre', { class: 'tn-diag', text: diagnostics() })),
      ];
    }
    function paneCredits() {
      return [
        section('Artwork',
          h('p', { text: 'All character and weapon art is the user-supplied imagery, cut from its backgrounds for this project; nothing was redrawn or generated.' }),
          h('ul', { class: 'tn-credits' },
            h('li', null, h('b', { text: 'Comic Thor' }), ' — illustration by ', h('b', { text: 'GuiPalomino' }), ' (2015), with the signature preserved below.'),
            h('li', null, h('b', { text: 'Mjolnir & Stormbreaker reference sheets' }), ' — © Marvel Cinematic Universe. MARVEL. All rights reserved. (Rights lines preserved below.)'),
            h('li', null, h('b', { text: 'Cinematic Thor renders' }), ' — film-likeness renders as supplied; their makers were not named in the files.'),
            h('li', null, h('b', { text: 'Chibi Thor & Loki' }), ' and the illustrated Mjolnir — fan art as supplied; original artists were not named in the files.'),
            h('li', null, h('b', { text: 'The circular emblem' }), ' — vectorised by contour tracing from the supplied insignia.')),
          h('div', { class: 'tn-credit-lines', 'data-tn-fallback': '' }, assets.img('credit-comic', '', 'GuiPalomino 2015'), assets.img('credit-stormbreaker', '', 'Stormbreaker sheet rights line'), assets.img('credit-mjolnir', '', 'Mjolnir sheet rights line'))),
        section('Original to this project',
          h('p', { class: 'tn-muted', text: 'The ravens, goats and frog silhouettes, the Skyforge sigil, the World Tree map, the eye of Odinsleep, all icons, the storm shader and every line of dialogue were made for this project. Thor and related characters are trademarks of Marvel; this is a personal, non-commercial fan customisation.' })),
        section('Version', h('p', { class: 'tn-muted', text: `THE NINE REALMS ${VERSION}. Code: MIT.` })),
      ];
    }
    function diagnostics() {
      return [`version ${VERSION}`, `environment ${eff().env}`, `storm ${storm.mode}`, `motion ${motionLevel()}`, `art embedded ${Object.keys(ASSETS).length}`, `stylus theme ${getComputedStyle(root).getPropertyValue('--tn-stylus').trim() === '1' ? 'yes' : 'no'}`, `records ${data.notes().length} notes · ${data.recent().length} recent · ${archives.collections().length} collections`].join('\n');
    }
    const TABS = [['realm', 'Realm', 'asgard', paneRealm], ['characters', 'Characters', 'hammer', paneCharacters], ['midgard', 'Midgard (feed)', 'midgard', paneMidgard], ['viewing', 'Hlidskjalf (viewing)', 'void', paneViewing], ['access', 'Access & keys', 'sight', paneAccess], ['worthiness', 'Worthiness', 'council', paneWorthiness], ['secrets', 'Secrets', 'bolt', paneSecrets], ['recovery', 'Recovery', 'moon', paneRecovery], ['credits', 'Credits', 'book', paneCredits]];
    function selectTab(id) {
      current = id;
      for (const [k, t] of Object.entries(tabsEl)) { t.setAttribute('aria-selected', String(k === id)); t.tabIndex = k === id ? 0 : -1; }
      for (const [k, p] of Object.entries(panes)) p.hidden = k !== id;
      const p = panes[id];
      if (p && !p.dataset.built) { append(p, [TABS.find((t) => t[0] === id)[3]()]); p.dataset.built = '1'; }
    }
    const LINES = ['The Council is in session.', 'Every change applies at once. Nothing leaves this browser.', 'Odin would have opinions. You need not heed them.', 'Heimdall is listening. He always is.'];
    const m = modal({
      id: 'tn-council-root', label: 'The All-Father’s Council — settings', kind: 'drawer', cls: 'tn-council',
      build: () => {
        panes = {}; tabsEl = {};
        statusEl = h('div', { class: 'tn-council__status', 'aria-live': 'polite', text: pick(LINES) });
        const tabBar = h('div', { class: 'tn-council__tabs', role: 'tablist', 'aria-orientation': 'vertical', 'aria-label': 'Council sections' });
        const body = h('div', { class: 'tn-council__body' });
        for (const [id, label, icon] of TABS) {
          tabsEl[id] = h('button', { type: 'button', role: 'tab', class: 'tn-tab tn-tab--v', id: 'tn-ctab-' + id, 'aria-controls': 'tn-cpane-' + id, onclick: () => selectTab(id) }, ICONS[icon](), label);
          tabBar.append(tabsEl[id]);
          panes[id] = h('div', { class: 'tn-council__pane', role: 'tabpanel', id: 'tn-cpane-' + id, 'aria-labelledby': 'tn-ctab-' + id, hidden: true });
          body.append(panes[id]);
        }
        tabBar.addEventListener('keydown', (e) => {
          if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return; e.preventDefault();
          const ids = TABS.map((t) => t[0]); const i = ids.indexOf(current); const n = ids[(i + (e.key === 'ArrowDown' ? 1 : ids.length - 1)) % ids.length]; selectTab(n); tabsEl[n].focus();
        });
        const E = eff();
        const head = h('header', { class: 'tn-council__head' + (E.art ? ' has-art' : '') },
          E.art && E.comicBackdrop ? h('div', { class: 'tn-council__panels', 'aria-hidden': 'true', style: { backgroundImage: assets.css('comic-panels') } }) : null,
          E.art ? h('div', { class: 'tn-council__figure', 'data-tn-fallback': '' }, assets.img('comic-thor', '', 'Thor, illustrated by GuiPalomino')) : null,
          h('div', { class: 'tn-council__titles' }, h('div', { class: 'tn-inscr', text: 'Settings' }), h('h2', { class: 'tn-modal__title', text: 'The All-Father’s Council' }), statusEl),
          h('button', { type: 'button', class: 'tn-iconbtn tn-council__x', 'aria-label': 'Close the Council', onclick: () => m.close() }, ICONS.x()));
        if (E.art) eggs.sawStyle('comic');
        const wrap = h('div', { class: 'tn-council__inner' }, head, h('div', { class: 'tn-council__main' }, tabBar, body));
        selectTab(current);
        return wrap;
      },
    });
    function open(tab) { if (tab) current = tab; m.rebuild(); m.open(); requestAnimationFrame(() => tabsEl[current] && tabsEl[current].focus()); }
    function close() { m.close(); }
    function exportAll() {
      download(`nine-realms-${dayKey()}.json`, { app: 'nine-realms', version: VERSION, exported: new Date().toISOString(), config: cfg, inscriptions: data.notes(), recent: data.recent(), archives: archives.read(), worthiness: eggs.got(), unlocks: unlocked() });
      status('Exported.');
    }
    async function importAll() {
      try {
        const d = await pickJSON();
        if (!d || d.app !== 'nine-realms') throw new Error('Not a Nine Realms export');
        if (!confirm('Replace the settings and records in this browser with the contents of this file?')) return;
        if (d.inscriptions) store.write('inscriptions', d.inscriptions, true);
        if (d.recent) store.write('recent', d.recent, true);
        if (d.archives) archives.replaceAll(d.archives);
        if (d.worthiness) store.write('worthiness', d.worthiness, true);
        if (d.unlocks) store.write('unlocks', d.unlocks, true);
        if (d.config) setCfg(readCfg(d.config));
        emit('notes'); emit('recent'); emit('worthiness'); emit('unlocks');
        raven.show({ kicker: 'The Royal Archives', title: 'Records restored', body: 'Your export has been read back in.', ms: 3000 });
      } catch (e) { raven.show({ kicker: 'Import failed', title: 'That file could not be read', body: String(e.message || e), ms: 5000 }); }
    }
    return { open, close, toggle: (t) => (m.isOpen() ? m.close() : open(t)), isOpen: m.isOpen, exportAll, importAll };
  })();

  /* ------------------------------------------------------------------ *
   * HEIMDALL'S SIGHT — the command palette: commands, your records,
   * YouTube search, and whatever else Heimdall happens to notice.
   * ------------------------------------------------------------------ */
  const sight = (() => {
    let input, list, items = [], sel = 0;
    function commands(q) {
      const nav = (label, url, icon) => ({ g: 'Travel', icon, label, run: () => go(url) });
      const cmd = (g, icon, label, run) => ({ g, icon, label, run });
      const v = watch.video();
      const out = [
        nav('Asgard — Home', '/', 'asgard'), nav('Midgard — Subscriptions', '/feed/subscriptions', 'midgard'), nav('Valhalla — Watch Later', '/playlist?list=WL', 'valhalla'),
        nav('Mimir’s Well — History', '/feed/history', 'well'), nav('The Royal Archives — Playlists', '/feed/playlists', 'archives'), nav('The Crossroads — Shorts', '/shorts', 'crossroads'),
        cmd('Tools', 'book', 'The Book of the Odinson — notes & bookmarks', () => book.open('notes')),
        cmd('Tools', 'well', 'Mimir’s Well — recently opened (local)', () => book.open('well')),
        cmd('Tools', 'archives', 'Royal Archives — your collections', () => book.open('archives')),
        cmd('Tools', 'queue', `The Royal Queue (${archives.queue().length})`, () => book.open('queue')),
        cmd('Tools', 'tree', 'Yggdrasil — map of the realms', () => yggdrasil.open()),
        cmd('Tools', 'moon', odinsleep.active ? 'Odinsleep — change or cancel' : 'Odinsleep — sleep timer', () => odinsleep.menu()),
        cmd('Modes', 'void', `${cfg.cinema ? 'Leave' : 'Enter'} Ginnungagap (cinema)`, () => toggleCinema()),
        cmd('Modes', 'snow', `${cfg.casket ? 'Thaw' : 'Open'} the Casket of Ancient Winters`, () => toggleCasket()),
        cmd('Modes', 'bolt', `Storm: ${cfg.storm ? 'still the storm' : 'summon the storm'}`, () => setCfg({ storm: !cfg.storm })),
        ...['calm', 'atmospheric', 'cinematic'].map((l) => cmd('Modes', 'bolt', `Storm intensity: ${l}`, () => setCfg({ stormLevel: l }))),
        cmd('Modes', 'hammer', `${cfg.art ? 'Hide' : 'Show'} character art`, () => setCfg({ art: !cfg.art })),
        cmd('Modes', 'midgard', `${cfg.companion ? 'Dismiss' : 'Summon'} the companion`, () => setCfg({ companion: !cfg.companion })),
        ...Object.entries(WARRIORS).map(([k, W]) => cmd('Warriors Three', 'midgard', `${cfg.filter === k ? 'Release' : 'Call'} ${W.name} — ${W.what}`, () => setCfg({ filter: cfg.filter === k ? '' : k }))),
        ...Object.entries(ENVS).filter(([k]) => envAvailable(k)).map(([k, E]) => cmd('Realms', 'theme', `Realm: ${E.name}`, () => eggs.setRealm(k))),
        cmd('Council', 'council', 'The All-Father’s Council (settings)', () => council.open()),
        cmd('Council', 'council', 'Worthiness', () => council.open('worthiness')),
        cmd('Council', 'council', 'Keyboard shortcuts', () => council.open('access')),
        cmd('Council', 'council', 'Recovery — export, import, ordinary YouTube', () => council.open('recovery')),
      ];
      if (router.page === 'watch' && v) {
        out.unshift(
          cmd('This video', 'note', `Inscribe a note at ${fmtTime(v.currentTime)}`, () => watch.openComposer()),
          cmd('This video', 'bookmark', `Bookmark ${fmtTime(v.currentTime)}`, () => watch.bookmark()),
          cmd('This video', 'archives', 'Place in the Archives or Queue', () => archives.choose(watch.meta())),
          ...watch.presets().map((r) => cmd('This video', 'speed', `Speed ${r}×`, () => watch.setSpeed(r))));
      }
      if (q.length >= 2) {
        const ql = q.toLowerCase();
        for (const n of data.notes()) if ((n.text + ' ' + n.title).toLowerCase().includes(ql)) out.push(cmd('Inscriptions', n.kind === 'bookmark' ? 'bookmark' : 'note', `${fmtTime(n.t)} ${n.text || 'Bookmark'} — ${n.title}`, () => go(`/watch?v=${encodeURIComponent(n.vid)}&t=${n.t}s`)));
        for (const r of data.recent().slice(0, 150)) if ((r.title + ' ' + r.ch).toLowerCase().includes(ql)) out.push(cmd('Mimir’s Well', 'well', `${r.title} — ${r.ch}`, () => go(`/watch?v=${encodeURIComponent(r.id)}`)));
        for (const c of archives.collections()) for (const it of c.items) if ((it.title + ' ' + c.name + ' ' + (c.tags || []).join(' ')).toLowerCase().includes(ql)) out.push(cmd('Royal Archives', 'archives', `${it.title} — ${c.name}`, () => go(`/watch?v=${encodeURIComponent(it.id)}`)));
        out.unshift(...eggs.sightSecrets(q));
      }
      return out;
    }
    function fuzzy(q, txt) {
      if (!q) return { score: 0, parts: [txt] };
      const t = txt.toLowerCase(), qq = q.toLowerCase(), d = t.indexOf(qq);
      if (d >= 0) return { score: 100 - d, parts: [txt.slice(0, d), h('mark', { text: txt.slice(d, d + qq.length) }), txt.slice(d + qq.length)] };
      let i = 0, score = 0, buf = ''; const parts = [];
      for (let j = 0; j < txt.length; j++) { if (i < qq.length && t[j] === qq[i]) { if (buf) parts.push(buf); buf = ''; parts.push(h('mark', { text: txt[j] })); i++; score += 2; } else buf += txt[j]; }
      if (buf) parts.push(buf);
      return i === qq.length ? { score, parts } : null;
    }
    function render() {
      const q = input.value.trim();
      items = [];
      for (const c of commands(q)) { const mm = c.g === 'Something stirs' ? { score: 1000, parts: [c.label] } : fuzzy(q, c.label); if (mm) items.push({ ...c, ...mm }); }
      if (q) items.sort((a, b) => b.score - a.score);
      if (q) items.splice(items[0] && items[0].g === 'Something stirs' ? 1 : 0, 0, { g: 'YouTube', icon: 'sight', label: `Search YouTube for “${q}”`, parts: [`Search YouTube for “${q}”`], run: () => go('/results?search_query=' + encodeURIComponent(q)) });
      items = items.slice(0, 80);
      sel = clamp(sel, 0, Math.max(0, items.length - 1));
      list.textContent = '';
      let lastG = '';
      items.forEach((it, i) => {
        if (it.g !== lastG && !q) { list.append(h('div', { class: 'tn-sight__group', role: 'presentation', text: it.g })); lastG = it.g; }
        list.append(h('div', { class: 'tn-sight__opt' + (it.g === 'Something stirs' ? ' is-secret' : ''), role: 'option', id: 'tn-opt-' + i, 'aria-selected': String(i === sel), onclick: () => runAt(i), onpointermove: () => { if (sel !== i) { sel = i; paint(); } } },
          h('i', null, (ICONS[it.icon] || ICONS.bolt)()), h('span', null, it.parts), q ? h('small', { text: it.g }) : null));
      });
      input.setAttribute('aria-activedescendant', items.length ? 'tn-opt-' + sel : '');
    }
    function paint() {
      $$('.tn-sight__opt', list).forEach((o) => o.setAttribute('aria-selected', String(o.id === 'tn-opt-' + sel)));
      const cur = $('#tn-opt-' + sel, list); cur && cur.scrollIntoView({ block: 'nearest' });
      input.setAttribute('aria-activedescendant', 'tn-opt-' + sel);
    }
    function runAt(i) { const it = items[i]; if (!it) return; m.close(); it.run(); }
    const m = modal({
      id: 'tn-sight-root', label: 'Heimdall’s Sight', kind: 'palette', cls: 'tn-sight',
      build: () => {
        input = h('input', { class: 'tn-sight__input', type: 'text', placeholder: 'Search YouTube, your notes and archives, or name a command…', 'aria-label': 'Heimdall’s Sight', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'tn-sight-list', autocomplete: 'off', spellcheck: 'false', 'data-tn-focus': '' });
        list = h('div', { class: 'tn-sight__list', role: 'listbox', id: 'tn-sight-list', 'aria-label': 'Results' });
        input.addEventListener('input', () => { sel = 0; render(); });
        input.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); paint(); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); paint(); }
          else if (e.key === 'Enter') { e.preventDefault(); runAt(sel); }
        });
        return h('div', { class: 'tn-sight__inner' },
          h('div', { class: 'tn-sight__top' }, h('span', { class: 'tn-sight__eye' }, ICONS.sight()), input),
          list,
          h('div', { class: 'tn-sight__foot' }, h('span', null, h('span', { class: 'tn-kbd', text: '↑↓' }), ' choose'), h('span', null, h('span', { class: 'tn-kbd', text: 'Enter' }), ' go'), h('span', null, h('span', { class: 'tn-kbd', text: 'Esc' }), ' close'), h('span', { class: 'tn-sight__motto', text: 'Nothing in the Nine Realms is hidden from Heimdall.' })));
      },
      onOpen: () => { input.value = ''; sel = 0; render(); eggs.achieve('sight'); companion.notice('search'); },
    });
    return { open: () => m.open(), close: m.close, toggle: () => (m.isOpen() ? m.close() : m.open()), isOpen: m.isOpen };
  })();

  /* ------------------------------------------------------------------ *
   * YGGDRASIL — the World Tree as a keyboard-accessible map.
   * The nine realms each lead somewhere useful; myth informs the pairing.
   * ------------------------------------------------------------------ */
  const yggdrasil = (() => {
    const NODES = [
      { realm: 'Asgard', to: 'Home', why: 'The golden city at the crown.', x: 50, y: 9, run: () => go('/') },
      { realm: 'Vanaheim', to: 'The Royal Archives', why: 'Realm of the Vanir: abundance, kept and ordered.', x: 20, y: 26, run: () => go('/feed/playlists') },
      { realm: 'Alfheim', to: 'The Crossroads (Shorts)', why: 'The light elves: bright and brief.', x: 80, y: 26, run: () => go('/shorts') },
      { realm: 'Midgard', to: 'Subscriptions', why: 'The mortals you follow, at the tree’s middle.', x: 50, y: 47, run: () => go('/feed/subscriptions') },
      { realm: 'Svartalfheim', to: 'Heimdall’s Sight', why: 'The dark realm, where only far sight finds anything.', x: 17, y: 58, run: () => sight.open() },
      { realm: 'Jotunheim', to: 'Mimir’s Well (History)', why: 'Mimir’s well lies beneath the root that reaches the giants.', x: 83, y: 58, run: () => go('/feed/history') },
      { realm: 'Nidavellir', to: 'The Book of the Odinson', why: 'The great forge, where things of worth are made.', x: 50, y: 74, run: () => book.open() },
      { realm: 'Niflheim', to: 'Casket of Ancient Winters', why: 'Ice and mist: everything distracting, frozen.', x: 24, y: 90, run: () => toggleCasket() },
      { realm: 'Muspelheim', to: 'Ginnungagap (cinema)', why: 'Fire beside the primordial void.', x: 76, y: 90, run: () => toggleCinema() },
    ];
    const EXTRA = [
      { realm: 'Valhalla', to: 'Watch Later', run: () => go('/playlist?list=WL') },
      { realm: 'The All-Father’s Council', to: 'Settings', run: () => council.open() },
    ];
    function tree() {
      const g = s('g', { class: 'tn-ygg__branches' });
      g.append(s('path', { d: 'M50 100 C49 80 51 64 50 47 C49 30 51 20 50 9', class: 'tn-ygg__trunk', pathLength: '1' }));
      for (const n of NODES.slice(1)) {
        const ty = n.y < 47 ? Math.max(n.y + 12, 22) : n.y - 10; const tx = 50;
        g.append(s('path', { d: `M${tx} ${ty} C${(tx + n.x) / 2} ${ty} ${n.x} ${(ty + n.y) / 2} ${n.x} ${n.y}`, pathLength: '1' }));
      }
      for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI; g.append(s('path', { class: 'tn-ygg__root', d: `M50 96 Q${50 + Math.cos(a) * 20} 100 ${50 + Math.cos(a) * 46} ${99 + Math.sin(a) * .5}`, pathLength: '1' })); }
      return s('svg', { class: 'tn-ygg__svg', viewBox: '0 0 100 102', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, g);
    }
    function travel(n) {
      m.close(); bifrost.viaYggdrasil(); eggs.achieve('yggdrasil');
      if (eff().stormbreaker && motionLevel() === 'full') stormbreakerFx(n.realm, n.run); else n.run();
    }
    const m = modal({
      id: 'tn-ygg-root', label: 'Yggdrasil — map of the Nine Realms', kind: 'dialog', cls: 'tn-ygg',
      build: () => {
        const map = h('div', { class: 'tn-ygg__map' }, tree(),
          NODES.map((n, i) => h('button', { type: 'button', class: 'tn-ygg__node', style: { left: n.x + '%', top: n.y + '%' }, 'data-i': i, 'aria-label': `${n.realm}: ${n.to}. ${n.why}`, onclick: () => travel(n) },
            h('span', { class: 'tn-ygg__dot', 'aria-hidden': 'true' }), h('span', { class: 'tn-ygg__realm', text: n.realm }), h('span', { class: 'tn-ygg__to', text: n.to }))));
        map.addEventListener('keydown', (e) => {
          const b = e.target.closest('.tn-ygg__node'); if (!b) return;
          const i = +b.dataset.i; const cur = NODES[i];
          const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (!dir) return;
          e.preventDefault();
          let best = -1, bd = Infinity;
          NODES.forEach((n, j) => { if (j === i) return; const dx = n.x - cur.x, dy = n.y - cur.y; const along = dx * dir[0] + dy * dir[1]; if (along <= 0) return; const d = along + Math.abs(dx * dir[1] + dy * dir[0]) * 2; if (d < bd) { bd = d; best = j; } });
          if (best >= 0) map.querySelector(`[data-i="${best}"]`).focus();
        });
        return h('div', { class: 'tn-ygg__inner' },
          h('div', { class: 'tn-modal__head' }, h('div', null, h('div', { class: 'tn-inscr', text: 'Navigation' }), h('h2', { class: 'tn-modal__title', text: 'Yggdrasil' })), h('button', { type: 'button', class: 'tn-iconbtn', 'aria-label': 'Close the map', onclick: () => m.close() }, ICONS.x())),
          h('p', { class: 'tn-muted tn-ygg__hint', text: 'Arrow keys move between realms; Enter travels.' }),
          map,
          h('div', { class: 'tn-ygg__extra' }, EXTRA.map((n) => h('button', { type: 'button', class: 'tn-btn tn-btn--sm', onclick: () => travel(n) }, h('b', { text: n.realm }), ' — ', n.to))));
      },
      onOpen: () => { requestAnimationFrame(() => { const f = $('#tn-ygg-root .tn-ygg__node[data-i="3"]'); f && f.focus(); }); },
    });
    return { open: () => { if (eff().stormbreaker && motionLevel() === 'full' && !m.isOpen()) stormbreakerFx('', () => m.open()); else m.open(); }, close: m.close, toggle: () => (m.isOpen() ? m.close() : yggdrasil.open()), isOpen: m.isOpen };
  })();
