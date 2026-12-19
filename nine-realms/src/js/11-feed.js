
  /* ------------------------------------------------------------------ *
   * FEED — Warriors Three filters, muted channels, the hover chip.
   * Filters are local, explainable keyword/length rules applied to what
   * is already on screen; nothing is sent anywhere, nothing is "trained".
   * ------------------------------------------------------------------ */
  const WARRIORS = {
    fandral: { name: 'Fandral', what: 'adventure & entertainment', icon: '⚔',
      words: ['adventure', 'trailer', 'travel', 'quest', 'explor', 'expedition', 'gameplay', 'game', "let's play", 'playthrough', 'speedrun', 'movie', 'film', 'music video', 'official video', 'comedy', 'sketch', 'stand-up', 'challenge', 'highlights', 'vlog', 'race', 'epic', 'action', 'anime', 'stunt', 'parkour', 'magic', 'heist', 'fight', 'battle'] },
    hogun: { name: 'Hogun', what: 'quiet, focused & instructive', icon: '◈',
      words: ['lecture', 'tutorial', 'course', 'lesson', 'explained', 'explainer', 'how to', 'how-to', 'guide', 'documentary', 'study', 'focus', 'ambient', 'lofi', 'lo-fi', 'meditation', 'calm', 'deep dive', 'analysis', 'essay', 'history of', 'science', 'physics', 'math', 'programming', 'coding', 'piano', 'classical', 'interview', 'review', 'restoration', 'woodworking', 'craft'] },
    volstagg: { name: 'Volstagg', what: 'long-form: 30 minutes or more', icon: '⌛', minSec: 1800,
      words: ['full movie', 'marathon', 'compilation', 'podcast', 'livestream', 'full album', 'supercut'] },
  };
  const ITEM_SEL = 'ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-playlist-video-renderer, #secondary yt-lockup-view-model, ytd-search yt-lockup-view-model';
  function itemInfo(item) {
    const a = item.querySelector('a#video-title-link[href], a#video-title[href], a#thumbnail[href], a[href*="/watch?v="], a[href^="/shorts/"]');
    const id = a && vidFromHref(a.getAttribute('href'));
    if (!id) return null;
    const tEl = item.querySelector('#video-title, h3 a, h3 [title], [class*="LockupMetadataViewModelTitle"], .yt-lockup-metadata-view-model__title');
    const title = ((tEl && (tEl.getAttribute('title') || tEl.textContent)) || '').trim().replace(/\s+/g, ' ');
    const cEl = item.querySelector('ytd-channel-name #text a, ytd-channel-name a, ytd-channel-name #text, .yt-content-metadata-view-model__metadata-text a, [class*="MetadataText"] a, .yt-content-metadata-view-model__metadata-text, [class*="MetadataText"]');
    const ch = ((cEl && cEl.textContent) || '').trim();
    const dEl = item.querySelector('ytd-thumbnail-overlay-time-status-renderer, yt-thumbnail-badge-view-model, badge-shape, [class*="BadgeShape"]');
    const dm = dEl && dEl.textContent.match(/\d+:\d{2}(?::\d{2})?/);
    return { id, title, ch, dur: dm ? parseDuration(dm[0]) : 0, short: !!(a && a.getAttribute('href').startsWith('/shorts/')) };
  }
  const feed = (() => {
    let gen = 0, mutes = [], bar, stats = { shown: 0, total: 0 };
    const compileMutes = () => { mutes = (cfg.muteChannels || '').split('\n').map((x) => x.trim().toLowerCase()).filter(Boolean); gen++; };
    compileMutes();
    on('config', (p) => { if ('muteChannels' in p || 'filter' in p || !Object.keys(p).length) { compileMutes(); run(); } });
    function matches(f, info, text) {
      const W = WARRIORS[f]; if (!W) return true;
      if (W.minSec && info.dur >= W.minSec) return true;
      return W.words.some((w) => text.includes(w));
    }
    function run() {
      const pg = router.page; const E = eff();
      const filterOn = E.filter && ['home', 'subs', 'search'].includes(pg);
      const active = filterOn || mutes.length;
      stats = { shown: 0, total: 0 };
      for (const item of $$(ITEM_SEL)) {
        if (!active) { if (item.hasAttribute('data-tn-hidden')) item.removeAttribute('data-tn-hidden'); continue; }
        const info = itemInfo(item); if (!info) continue;
        const sig = gen + '|' + (filterOn ? E.filter : '') + '|' + info.id + '|' + info.dur;
        let hide;
        if (item.dataset.tnSig === sig) hide = item.hasAttribute('data-tn-hidden');
        else {
          item.dataset.tnSig = sig;
          hide = false;
          if (info.ch && mutes.includes(info.ch.toLowerCase())) hide = true;
          else if (filterOn && !item.closest('#secondary') && !matches(E.filter, info, (info.title + ' ' + info.ch).toLowerCase())) hide = true;
          if (hide) item.setAttribute('data-tn-hidden', ''); else item.removeAttribute('data-tn-hidden');
        }
        if (filterOn && !item.closest('#secondary')) { stats.total++; if (!hide) stats.shown++; }
      }
      renderBar();
    }
    function renderBar() {
      const pg = router.page; const E = eff();
      const host = pg === 'home' ? $('ytd-browse[page-subtype="home"]:not([hidden]) ytd-rich-grid-renderer') : pg === 'subs' ? $('ytd-browse[page-subtype="subscriptions"]:not([hidden]) ytd-rich-grid-renderer, ytd-browse[page-subtype="subscriptions"]:not([hidden]) ytd-section-list-renderer') : null;
      if (!host || E.hideHomeFeed && pg === 'home') { bar && bar.remove(); return; }
      if (!bar) bar = h('div', { id: 'tn-warriors', role: 'group', 'aria-label': 'The Warriors Three — local feed filters' });
      bar.textContent = '';
      const f = E.filter;
      append(bar, [
        h('span', { class: 'tn-warriors__lead' }, h('span', { class: 'tn-inscr', text: 'The Warriors Three' })),
        Object.entries(WARRIORS).map(([k, W]) => h('button', { type: 'button', class: 'tn-chip tn-chip--warrior', 'aria-pressed': String(f === k), title: `${W.name}: ${W.what}`, onclick: () => setCfg({ filter: f === k ? '' : k }) }, h('i', { text: W.icon, 'aria-hidden': 'true' }), W.name, h('small', { text: W.what }))),
        f ? h('span', { class: 'tn-warriors__status' }, `Showing ${stats.shown} of ${stats.total}. `,
          h('details', { class: 'tn-warriors__rules' }, h('summary', { text: 'How does ' + WARRIORS[f].name + ' choose?' }),
            h('p', { text: `Kept when the title or channel contains: ${WARRIORS[f].words.join(', ')}${WARRIORS[f].minSec ? ` — or the video runs ${WARRIORS[f].minSec / 60} minutes or longer` : ''}. Applied only to what this page has loaded, in this browser.` }))) : null,
      ]);
      if (host.previousElementSibling !== bar) host.parentElement.insertBefore(bar, host);
    }
    function mute(ch) {
      if (!ch) return; const list = (cfg.muteChannels || '').split('\n').map((x) => x.trim()).filter(Boolean);
      if (!list.some((x) => x.toLowerCase() === ch.toLowerCase())) list.push(ch);
      setCfg({ muteChannels: list.join('\n') });
      raven.show({ kicker: 'Silenced', title: `${ch} is muted`, body: 'Their videos are hidden here. Undo in the Council › Midgard (feed).', ms: 3400, actions: [{ label: 'Undo', run: () => setCfg({ muteChannels: list.filter((x) => x !== ch).join('\n') }) }] });
    }
    return { run, mute };
  })();

  /** Hover chip: place any card in the Archives, or mute its channel. */
  const chip = (() => {
    let el, cur = null, hideT;
    function ensure() {
      if (el) return;
      el = h('div', { id: 'tn-chip', role: 'group', 'aria-label': 'Video actions' },
        h('button', { type: 'button', class: 'tn-chip-btn', title: 'Place in the Royal Archives or Queue', onclick: (e) => { e.preventDefault(); e.stopPropagation(); cur && archives.choose(itemInfo(cur)); } }, ICONS.plus(), h('span', { text: 'Archive' })),
        h('button', { type: 'button', class: 'tn-chip-btn', title: 'Queue next', 'aria-label': 'Add to the Royal Queue', onclick: (e) => { e.preventDefault(); e.stopPropagation(); cur && archives.enqueue(itemInfo(cur)); } }, ICONS.queue()),
        h('button', { type: 'button', class: 'tn-chip-btn', title: 'Mute this channel', 'aria-label': 'Mute this channel', onclick: (e) => { e.preventDefault(); e.stopPropagation(); const i = cur && itemInfo(cur); i && feed.mute(i.ch); } }, ICONS.mute()));
      el.addEventListener('pointerenter', () => clearTimeout(hideT));
      el.addEventListener('pointerleave', () => { hideT = setTimeout(hide, 250); });
      doc.body.append(el);
    }
    function hide() { if (el) el.classList.remove('is-on'); cur = null; }
    function onOver(e) {
      if (!eff().hoverChip) return;
      const item = e.target.closest && e.target.closest(ITEM_SEL);
      if (!item || item === cur) return;
      const th = item.querySelector('ytd-thumbnail, yt-thumbnail-view-model, a#thumbnail');
      if (!th) return;
      ensure(); clearTimeout(hideT);
      cur = item;
      const r = th.getBoundingClientRect();
      if (r.width < 120) { hide(); return; }
      el.style.left = (r.left + 8) + 'px'; el.style.top = (r.top + 8) + 'px';
      el.classList.add('is-on');
    }
    function onOut(e) { if (!cur) return; const to = e.relatedTarget; if (to && (cur.contains(to) || (el && el.contains(to)))) return; hideT = setTimeout(hide, 200); }
    function init() { doc.addEventListener('pointerover', onOver, { passive: true }); doc.addEventListener('pointerout', onOut, { passive: true }); window.addEventListener('scroll', () => hide(), { passive: true }); }
    return { init, hide, current: () => cur && itemInfo(cur) };
  })();
