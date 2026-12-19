
  /* ------------------------------------------------------------------ *
   * THE COMPANION — chibi Thor (and, usually, a cat who is his brother).
   * Peeks from the bottom edge while you are busy, rises with Loki when
   * you go idle, naps through long viewing, mourns missing records,
   * celebrates finished lists, and is bewildered by poking.
   * ------------------------------------------------------------------ */
  const LINES = {
    greet: ['Ah! Another moving picture. Truly, Midgard’s archives are without end.', 'Heimdall said you would come. Heimdall says a great many things.', 'Welcome back to the archive, friend.'],
    watch: ['An excellent selection. Volstagg would approve.', 'I have watched three hours of this mortal explaining miniature trains. I understand his passion completely.', 'Midgardians recorded everything. Even the weather. Especially the weather.', 'This one has a strong opening. I, too, have strong openings.', 'Sif would have something sharp to say about this. Probably a sword.'],
    idle: ['Loki has been quiet for a while. That is never good.', 'The cat is my brother. Please do not ask.', 'Father once slept for a whole season. I admire the commitment.', 'I have grown fond of Midgard’s coffee. I no longer break the cups.'],
    search: ['Heimdall sees all. I mostly see thumbnails.', 'Ask, and the archive answers.'],
    shorts: ['The Crossroads: many roads, each a minute long.', 'Brief tales! Fandral would approve of the pace.'],
    celebrate: ['The whole list! Skurge could not have held that bridge more bravely.', 'Victory! Bring the mead. The Asgardian kind.', 'Finished! The skalds will hear of this.'],
    longing: ['I miss my hammer. It was a very good hammer.', 'Stormbreaker is fine. It is a fine axe. It is not Mjolnir.'],
    bewildered: ['Brother, release the cursor.', 'That is quite enough poking.', 'Is this a Midgardian greeting? A strange one.'],
    night: ['It is late, even by Asgard’s clocks. The hammer knows a sleep spell — Odinsleep.', 'The ravens have gone to roost. Perhaps you should too.'],
    nap: ['…mmh… another…', '…the Warriors Three… owe me… a boar…'],
    ad: ['An advertisement. It smells faintly of Roxxon.'],
    like: ['You honour this recording.', 'A fine judgement.'],
    launcher: ['Careful — it is heavier than it looks.', 'The hammer listens to the worthy. And to the keyboard.'],
    dodge: ['Ha! It does that.', 'Not this time, it says.'],
    loki: ['Brother, release the cursor.', 'He insisted on coming.', 'Loki says hello. Loki does not mean it.'],
  };
  const FREQ = { off: [0, Infinity], rare: [.35, 360000], sometimes: [.6, 150000], chatty: [.9, 50000] };
  const ART = { rest: 'chibi-cat', point: 'chibi-point', sad: 'chibi-sad', loki: 'chibi-snake', nap: 'chibi-cat', celebrate: 'chibi-point', bewildered: 'chibi-point', longing: 'chibi-sad' };

  const companion = (() => {
    let el, figure, bubble, bubbleT, moodT, state = 'rest', lastLine = 0, lastText = '', clicks = [], idleT, isIdle = false, playSince = 0, napT;
    function build() {
      figure = h('button', { type: 'button', class: 'tn-pet__figure', 'aria-label': 'Chibi Thor — say something' });
      bubble = h('div', { class: 'tn-pet__bubble', role: 'status', 'aria-live': 'polite' });
      el = h('div', { id: 'tn-pet', 'data-side': cfg.companionSide },
        bubble,
        h('div', { class: 'tn-pet__zzz', 'aria-hidden': 'true' }, h('i', { text: 'z' }), h('i', { text: 'z' }), h('i', { text: 'Z' })),
        h('div', { class: 'tn-pet__marks', 'aria-hidden': 'true' }, h('i', { text: '?' }), h('i', { text: '!' }), h('i', { text: '?' })),
        figure,
        h('button', { type: 'button', class: 'tn-pet__hide', 'aria-label': 'Send the companion away (he can return from the Council)', onclick: () => { setCfg({ companion: false }); raven.show({ title: 'He has gone to the Council chambers', body: 'Bring him back from the All-Father’s Council › Characters.', ms: 4200 }); } }, ICONS.x()));
      figure.addEventListener('click', onPoke);
      let drag = null;
      figure.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, off: cfg.companionOffset || 0, moved: false }; figure.setPointerCapture(e.pointerId); });
      figure.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 6) drag.moved = true; if (drag.moved) el.style.setProperty('--tn-pet-off', clamp(drag.off + (cfg.companionSide === 'left' ? dx : -dx), 0, innerWidth - 220) + 'px'); });
      figure.addEventListener('pointerup', (e) => { if (drag && drag.moved) { const v = parseFloat(el.style.getPropertyValue('--tn-pet-off')) || 0; setCfg({ companionOffset: v }, { silent: true }); figure.dataset.dragged = '1'; setTimeout(() => delete figure.dataset.dragged, 50); } drag = null; });
      doc.body.append(el);
      setArt();
      place();
      for (const t of ['pointermove', 'keydown', 'wheel', 'pointerdown']) window.addEventListener(t, onActivity, { passive: true, capture: true });
      onActivity();
    }
    function place() { if (!el) return; el.dataset.side = cfg.companionSide; el.style.setProperty('--tn-pet-off', (cfg.companionOffset || 0) + 'px'); }
    function setArt() {
      if (!figure) return;
      const name = ART[state] || ART.rest;
      if (figure.dataset.art === name + state) return;
      figure.dataset.art = name + state;
      figure.textContent = '';
      if (name === 'chibi-sad') append(figure, [h('span', { class: 'tn-pet__stack', 'data-tn-fallback': '' }, assets.img('chibi-sad-body', 'tn-pet__img'), assets.img('chibi-sad-dream', 'tn-pet__dream'))]);
      else append(figure, [h('span', { class: 'tn-pet__stack', 'data-tn-fallback': '' }, assets.img(name, 'tn-pet__img'))]);
      el.dataset.state = state;
    }
    function mood(next, ms = 6000) {
      if (!el) return;
      clearTimeout(moodT);
      state = next; setArt();
      el.classList.add('is-up');
      if (next !== 'rest') moodT = setTimeout(() => { state = 'rest'; setArt(); if (!isIdle) el.classList.remove('is-up'); }, ms);
      const kind = { sad: null, celebrate: 'celebrate', bewildered: 'bewildered', longing: 'longing', loki: 'loki' }[next];
      if (kind) say(kind, true);
    }
    function say(kind, force = false) {
      const E = eff();
      if (!el || E.dialogue === 'off' || !LINES[kind]) return;
      const [p, gap] = FREQ[E.dialogue] || FREQ.sometimes;
      const now = Date.now();
      if (!force && (now - lastLine < gap || Math.random() > p)) return;
      lastLine = now;
      let line = pick(LINES[kind]); if (line === lastText && LINES[kind].length > 1) line = pick(LINES[kind]);
      lastText = line;
      bubble.textContent = line;
      el.classList.add('is-talking', 'is-up');
      clearTimeout(bubbleT);
      bubbleT = setTimeout(() => { el && el.classList.remove('is-talking'); if (el && !isIdle && state === 'rest') el.classList.remove('is-up'); }, 3200 + line.length * 45);
    }
    /** small reactions to events elsewhere */
    function notice(evt) {
      if (!el) return;
      if (evt === 'dodge') say('dodge', true);
      else if (evt === 'launcher') say('launcher');
      else if (evt === 'search') say('search');
      else if (evt === 'like') say('like');
      else if (evt === 'video') say('watch');
      else if (evt === 'shorts') say('shorts');
      else if (evt === 'ad') say('ad');
      else if (evt === 'throg') mood('longing', 7000);
      else if (evt === 'celebrate') mood('celebrate', 5000);
    }
    function onPoke(e) {
      if (figure.dataset.dragged) return;
      const now = Date.now();
      clicks = clicks.filter((t) => now - t < 2500); clicks.push(now);
      if (clicks.length >= 4) { clicks = []; el.classList.remove('is-bewildered'); void el.offsetWidth; el.classList.add('is-bewildered'); mood('bewildered', 3500); setTimeout(() => el && el.classList.remove('is-bewildered'), 1600); eggs.poked(); return; }
      el.classList.remove('is-hop'); void el.offsetWidth; el.classList.add('is-hop');
      const hr = new Date().getHours();
      say(hr >= 23 || hr < 5 ? 'night' : router.page === 'watch' ? 'watch' : pick(['greet', 'idle']), true);
    }
    function onActivity() {
      if (!el) return;
      if (isIdle) { isIdle = false; if (state === 'rest' || state === 'loki') { state = 'rest'; setArt(); } if (!el.classList.contains('is-talking')) el.classList.remove('is-up'); }
      clearTimeout(idleT);
      idleT = setTimeout(() => { isIdle = true; if (!el) return; if (playing()) return; el.classList.add('is-up'); if (eff().eggs && eff().mischief && Math.random() < .12) { state = 'loki'; setArt(); eggs.found('loki'); } say('idle'); }, 75000);
    }
    const playing = () => { const v = watch.video(); return !!(v && !v.paused && router.page === 'watch'); };
    /** media hooks from the watch module */
    function onPlayState(isPlaying) {
      if (!el) return;
      el.classList.toggle('is-watching', isPlaying);
      clearTimeout(napT);
      if (isPlaying) {
        if (!playSince) playSince = Date.now();
        napT = setTimeout(() => { if (playing() && el) { state = 'nap'; setArt(); el.classList.add('is-napping'); } }, Math.max(0, 45 * 60000 - (Date.now() - playSince)));
      } else {
        playSince = 0; el.classList.remove('is-napping'); if (state === 'nap') { state = 'rest'; setArt(); }
      }
    }
    function sync() {
      const E = eff();
      if (!E.companion || !E.art) { if (el) { el.remove(); el = null; figure = null; } return; }
      if (!el) build(); else if (!el.isConnected) doc.body.append(el);
      el.classList.toggle('is-still', !E.companionAnim || motionLevel() !== 'full');
      place();
    }
    on('config', (p) => { if ('companionSide' in p) place(); });
    return { sync, mood, say, notice, onPlayState, get el() { return el; } };
  })();

  /** First-run introduction: the pointing chibi shows where things live. */
  const onboarding = (() => {
    const STEPS = [
      { title: 'Welcome to the Nine Realms', body: 'YouTube is now Heimdall’s archive of Midgard. Nothing about your account changes — everything here is stored in this browser only.', target: null },
      { title: 'Mjolnir answers commands', body: 'The hammer in the corner opens Cinema, Heimdall’s Sight, the Royal Queue, bookmarks, realms and the map. It is occasionally reluctant. It always obeys a keyboard.', target: '#tn-mjolnir' },
      { title: 'Heimdall’s Sight', body: `Press ${'Alt+K'.replace('Alt', isMac ? '⌥' : 'Alt')} to search YouTube, your notes, your archives and every command at once.`, target: null },
      { title: 'The All-Father’s Council', body: `Every effect can be tuned or switched off in the Council (${isMac ? '⌥' : 'Alt'}+O). If anything ever misbehaves, Alt+Shift+0 restores ordinary YouTube instantly.`, target: null },
    ];
    let el, i = 0;
    function show() {
      if (store.read('onboarded', false) || !doc.body || !eff().art) return;
      i = 0; render();
    }
    function render() {
      el && el.remove();
      const st = STEPS[i];
      el = h('div', { id: 'tn-onboard', role: 'dialog', 'aria-label': 'Introduction', 'aria-live': 'polite' },
        h('div', { class: 'tn-onboard__art', 'data-tn-fallback': '' }, assets.img('chibi-point', '')),
        h('div', { class: 'tn-onboard__card' },
          h('div', { class: 'tn-inscr tn-onboard__step', text: `${i + 1} of ${STEPS.length}` }),
          h('div', { class: 'tn-onboard__title', text: st.title }),
          h('p', { class: 'tn-onboard__body', text: st.body }),
          h('div', { class: 'tn-onboard__actions' },
            h('button', { type: 'button', class: 'tn-btn tn-btn--ghost', text: 'Skip', onclick: done }),
            h('button', { type: 'button', class: 'tn-btn tn-btn--gold', 'data-tn-focus': '', text: i < STEPS.length - 1 ? 'Next' : 'To Asgard', onclick: () => { if (++i >= STEPS.length) done(); else render(); } }))));
      doc.body.append(el);
      $$('.tn-onboard-target').forEach((x) => x.classList.remove('tn-onboard-target'));
      if (st.target) { const t = $(st.target); t && t.classList.add('tn-onboard-target'); }
    }
    function done() { store.write('onboarded', true, true); el && el.remove(); el = null; $$('.tn-onboard-target').forEach((x) => x.classList.remove('tn-onboard-target')); eggs.achieve('bifrost'); }
    return { show, restart: () => { store.write('onboarded', false, true); show(); } };
  })();
