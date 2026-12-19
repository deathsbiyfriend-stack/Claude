
  /* ------------------------------------------------------------------ *
   * SECRETS & WORTHINESS
   * Every effect here is cosmetic and temporary. None of them touches
   * settings, playback, navigation or anything belonging to your account.
   * No achievement rewards watching more.
   * ------------------------------------------------------------------ */
  const ACH = {
    bifrost:   ['The Bifrost Opens', 'Completed the introduction.'],
    sight:     ['Heimdall’s Apprentice', 'Looked through Heimdall’s Sight.'],
    mimir:     ['A Draught from Mimir’s Well', 'Inscribed a first note.'],
    archivist: ['Keeper of the Royal Archives', 'Founded a collection.'],
    odinsleep: ['The Long Sleep', 'Set an Odinsleep timer.'],
    casket:    ['Fimbulwinter', 'Opened the Casket of Ancient Winters.'],
    yggdrasil: ['Root to Crown', 'Travelled by the World Tree.'],
    saga:      ['A Saga Complete', 'Watched a playlist to its final entry.'],
    worthy:    ['Whosoever Is Quick', 'Caught Mjolnir as it slid aside.', true],
    throg:     ['The Frog of Thunder', 'Found the smallest god of thunder.', true],
    skurge:    ['He Held the Bridge', 'Finished a long queue, one after another.', true],
    jim83:     ['A Cane in a Cave', 'Opened Journey Into Mystery No. 83.', true],
    bill337:   ['Worthy, Though Not of Asgard', 'Lit the Skyforge.', true],
    blake:     ['Doctor’s Orders', 'Became the Mortal Physician.', true],
    goats:     ['Toothgnasher & Toothgrinder', 'Saw the goats go by.', true],
    loki:      ['Brother, Please', 'Caught Loki at mischief.', true],
    jane:      ['Worthy, Too', 'Remembered the Mighty Thor.', true],
    thunderstrike: ['Thunderstrike', 'Remembered the mortal who carried the mace.', true],
    three:     ['The Three Thors', 'Saw the Odinson drawn three different ways.', true],
    king:      ['Long Live the King', 'Unlocked the Last King.', true],
    gorr:      ['The Last God', 'Spoke the name that ends gods.', true],
  };
  const KING_AT = 8;

  const eggs = (() => {
    const got = () => store.read('worthiness', {});
    let keyBuf = '', lokiActive = false, lastLoki = +(session.get('lastLoki') || 0), seen = new Set(JSON.parse(session.get('seenStyles') || '[]'));
    function achieve(id) {
      if (!ACH[id] || got()[id]) return;
      const g = { ...got(), [id]: Date.now() }; store.write('worthiness', g, true);
      const [title, body] = ACH[id];
      if (id === 'skurge') raven.show({ kicker: '', title: 'He held the bridge.', body, art: 'raven', ms: 5200, tone: 'quiet' });
      else raven.show({ kicker: 'Worthiness', title, body, art: 'emblem', ms: 4200, tone: 'gold' });
      emit('worthiness');
      if (!unlocked().king && Object.keys(g).length >= KING_AT) unlock('king');
    }
    function unlock(k) {
      const u = { ...unlocked(), [k]: Date.now() }; store.write('unlocks', u, true);
      if (k === 'king') {
        raven.show({ kicker: 'A realm is unlocked', title: 'The Last King', body: 'Far ahead in time, an old king holds a dying Earth together. Choose him from the Council › Realm.', art: 'mcu-raise', ms: 8000, actions: [{ label: 'Go there now', primary: true, run: () => setRealm('king') }] });
        achieve('king');
      }
      if (k === 'lastgod') { achieve('gorr'); }
      emit('unlocks');
    }
    function setRealm(k) { if (!ENVS[k] || !envAvailable(k)) return; stormbreakerFx(ENVS[k].name, () => setCfg({ env: k })); }
    // ---- No. 83 · Journey Into Mystery (August 1962) ----
    function jim83(force) {
      if (!eff().eggs && !force) return;
      const onNow = !root.classList.contains('tn-silver');
      root.classList.toggle('tn-silver', onNow); session.set('silver', onNow ? '1' : '');
      if (onNow) { achieve('jim83'); raven.show({ kicker: 'Journey Into Mystery · No. 83', title: 'August, 1962', body: 'A physician on holiday in Norway shelters in a cave, finds a gnarled walking stick, strikes it — and a god of thunder stands where he stood. The archive dresses itself for the occasion. (Find this again to put it away.)', art: 'comic-thor', ms: 9000 }); }
    }
    // ---- No. 337 · the Skyforge (November 1983) ----
    function bill337(force) {
      if (!eff().eggs && !force) return;
      const onNow = !root.classList.contains('tn-skyforge');
      if (!onNow) { root.classList.remove('tn-skyforge'); session.set('skyforge', ''); return; }
      stormbreakerFx('The Skyforge', () => {
        root.classList.add('tn-skyforge'); session.set('skyforge', '1'); achieve('bill337');
        raven.show({ kicker: 'Thor No. 337 · November 1983', title: 'The Skyforge burns', body: 'A new creative era began with an alien champion proving worthy of Mjolnir. Odin had a second hammer forged for him: Stormbreaker. (In the films the name belongs to an axe.) This sigil is an original mark made for this archive, not his.', art: 'sigil', ms: 9500 });
      });
    }
    // ---- Throg ----
    function rollThrog() { if (!eff().eggs) return false; if (session.get('throg') === 'force') { session.set('throg', 'seen'); return true; } if (session.get('throg')) return false; const r = Math.random() < 1 / 30; if (r) session.set('throg', 'seen'); return r; }
    function throgCaught() { achieve('throg'); companion.notice('throg'); raven.show({ kicker: 'A very small god', title: 'The Frog of Thunder', body: 'Somewhere in Central Park, a frog was once found worthy. He has returned the hammer. For now.', art: 'frog', ms: 6000 }); }
    function summonThrog() { session.set('throg', 'force'); if (!cfg.launcher) setCfg({ launcher: true }); mjolnir.rebuild(); }
    // ---- The Mortal Physician ----
    function blake() {
      if (cfg.env === 'blake') { const back = store.read('preBlake', 'golden'); setCfg({ env: back }); raven.show({ kicker: 'The cane strikes stone', title: 'The god returns', body: 'Full presentation restored.', ms: 3000, art: 'emblem' }); return; }
      store.write('preBlake', cfg.env, true); setCfg({ env: 'blake' }); achieve('blake');
      raven.show({ kicker: 'The Mortal Physician', title: 'Doctor Blake’s hours', body: 'Minimal and fast: no storm, no art, no flourish. Type “blake” again (or choose a realm in the Council) to strike the cane.', ms: 6000 });
    }
    // ---- Toothgnasher & Toothgrinder ----
    function goats(force) {
      const E = eff();
      if (!doc.body || (!force && (!E.eggs || motionLevel() !== 'full'))) return;
      if (!force) { const last = store.read('goatsAt', 0); if (Date.now() - last < 36 * 3600e3 || Math.random() > 1 / 70) return; }
      store.write('goatsAt', Date.now(), true);
      const el = h('div', { id: 'tn-goats', 'aria-hidden': 'true' },
        h('div', { class: 'tn-goats__chariot' }, GLYPH.goat('tn-goat--a'), GLYPH.goat('tn-goat--b')));
      el.addEventListener('click', () => { achieve('goats'); companion.say('idle', true); });
      doc.body.append(el);
      if (E.sfx) hoofbeats();
      setTimeout(() => el.remove(), 9000);
    }
    function hoofbeats() {
      try {
        const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC();
        const t0 = ac.currentTime + .05;
        for (let i = 0; i < 22; i++) {
          const t = t0 + i * .21 + (i % 2) * .07; const o = ac.createOscillator(); const g = ac.createGain();
          o.type = 'triangle'; o.frequency.setValueAtTime(190 + (i % 3) * 30, t); o.frequency.exponentialRampToValueAtTime(70, t + .06);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.06, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + .09);
          o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .1);
        }
        setTimeout(() => ac.close(), 6000);
      } catch { /* audio is optional */ }
    }
    // ---- Loki's mischief: rare, brief, cosmetic ----
    function mischief(force) {
      const E = eff();
      if (!force && (!E.eggs || !E.mischief || lokiActive || Date.now() - lastLoki < 20 * 60000 || Math.random() > 1 / 25)) return;
      lastLoki = Date.now(); session.set('lastLoki', String(lastLoki)); lokiActive = true;
      const kind = pick(['tint', 'pet', 'plaque']);
      const clear = () => { lokiActive = false; root.classList.remove('tn-loki'); document.removeEventListener('click', caught, true); };
      const caught = (e) => { if (e.target.closest && e.target.closest('#tn-pet, #tn-plaque, #tn-brand, #tn-hero')) { achieve('loki'); clear(); } };
      document.addEventListener('click', caught, true);
      if (kind === 'tint') root.classList.add('tn-loki');
      else if (kind === 'pet') companion.mood('loki', 7000);
      else { const p = $('#tn-plaque .tn-plaque__realm .tn-inscr'); if (p) { const was = p.textContent; p.textContent = 'Loki’s Realm (temporarily)'; setTimeout(() => { if (p.isConnected) p.textContent = was; }, 7000); } else root.classList.add('tn-loki'); }
      setTimeout(clear, 7000);
    }
    function found(k) { if (k === 'loki') { /* reaching the idle-Loki state is enough to have *seen* him */ } }
    function poked() { /* hook for future reactions */ }
    function sawStyle(style) { seen.add(style); session.set('seenStyles', JSON.stringify([...seen])); if (seen.size >= 3) achieve('three'); }
    function skurge(n) { achieve('skurge'); }
    /** Typed secrets (outside text fields). Digits only off the video page — there they seek. */
    function onKey(e) {
      if (e.ctrlKey || e.altKey || e.metaKey || isTyping(e.target) || e.key.length !== 1) return;
      const digit = /\d/.test(e.key);
      if (digit && (router.page === 'watch' || router.page === 'shorts')) { keyBuf = ''; return; }
      keyBuf = (keyBuf + e.key.toLowerCase()).slice(-16);
      if (!cfg.eggs) return;
      if (keyBuf.endsWith('337')) { keyBuf = ''; bill337(); }
      else if (/(^|\D)83$/.test(keyBuf)) { keyBuf = ''; jim83(); }
      else if (keyBuf.endsWith('throg')) { keyBuf = ''; summonThrog(); }
      else if (keyBuf.endsWith('blake')) { keyBuf = ''; blake(); }
      else if (keyBuf.endsWith('loki')) { keyBuf = ''; mischief(true); }
      else if (keyBuf.endsWith('goats')) { keyBuf = ''; goats(true); }
    }
    /** Secrets spoken into Heimdall's Sight. Returns a command list for the palette. */
    function sightSecrets(q) {
      q = q.toLowerCase().trim();
      const out = [];
      const add = (label, run) => out.push({ g: 'Something stirs', icon: '✶', label, run });
      if (/^(83|jim ?83|journey into mystery( (no\.? ?|#)?83)?)$/.test(q)) add('Open Journey Into Mystery No. 83', () => jim83(true));
      if (/^(337|thor ?(#|no\.? ?)?337|skyforge|beta ray bill|stormbreaker)$/.test(q)) add('Light the Skyforge', () => bill337(true));
      if (/^(throg|frog of thunder|simon walters)$/.test(q)) add('Summon a very small god', summonThrog);
      if (/^(blake|donald blake|dr\.? blake|the mortal physician)$/.test(q)) add(cfg.env === 'blake' ? 'Strike the cane' : 'Become the Mortal Physician', blake);
      if (/^(toothgnasher|toothgrinder|goats|tanngnjostr|tanngrisnir)$/.test(q)) add('Call the goats', () => goats(true));
      if (/^(loki|mischief)$/.test(q)) add('Invite mischief (cosmetic, brief)', () => mischief(true));
      if (/^(long live the king|king thor|the last king|all-father thor)$/.test(q)) add('Crown the Last King', () => { unlock('king'); setRealm('king'); });
      if (/^(gorr|necrosword|all-black|the last god|god butcher|godbomb)$/.test(q)) add('Speak the name that ends gods', () => { unlock('lastgod'); setRealm('lastgod'); });
      if (/^(jane|jane foster|mighty thor)$/.test(q)) add('Remember the Mighty Thor', () => { achieve('jane'); raven.show({ kicker: 'The Mighty Thor', title: 'Jane Foster', body: 'When the Odinson could no longer lift the hammer, Mjolnir chose Jane Foster — a doctor who carried the hammer while fighting her own illness. In the films her story arrives much later and differently.', art: 'emblem', ms: 9000 }); });
      if (/^(thunderstrike|eric masterson)$/.test(q)) add('Remember Thunderstrike', () => { achieve('thunderstrike'); raven.show({ kicker: 'Thunderstrike', title: 'Eric Masterson', body: 'An architect who once shared Thor’s existence, and was later given an enchanted mace of his own. A comics-only chapter.', art: 'emblem', ms: 8000 }); });
      if (/^(destroyer|the destroyer)$/.test(q)) add('Wake the Destroyer (emergency reset — asks first)', () => council.open('recovery'));
      if (/^(odinsleep)$/.test(q)) add('Odinsleep timer', () => odinsleep.menu());
      if (/^(casket|casket of ancient winters|fimbulwinter)$/.test(q)) add(cfg.casket ? 'Thaw the Casket' : 'Open the Casket of Ancient Winters', toggleCasket);
      if (/^(another|another!)$/.test(q)) add('Another!', () => raven.show({ kicker: 'A Midgard custom', title: 'This drink — I like it', body: 'In Midgard one does not throw the cup. Thor learned this the expensive way.', ms: 5000 }));
      return out;
    }
    function sync() {
      root.classList.toggle('tn-silver', session.get('silver') === '1' && cfg.eggs);
      root.classList.toggle('tn-skyforge', session.get('skyforge') === '1' && cfg.eggs);
    }
    return { achieve, unlock, got, rollThrog, throgCaught, jim83, bill337, blake, goats, mischief, found, poked, skurge, sawStyle, onKey, sightSecrets, setRealm, sync };
  })();
