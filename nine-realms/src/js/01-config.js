
  /* ------------------------------------------------------------------ *
   * CONFIGURATION — the All-Father's Council keeps these
   * ------------------------------------------------------------------ */
  const DEFAULT_KEYS = {
    sight: 'Alt+KeyK', council: 'Alt+KeyO', book: 'Alt+KeyJ', map: 'Alt+KeyY',
    note: 'Alt+KeyN', bookmark: 'Alt+KeyB', archive: 'Alt+KeyQ', next: 'Alt+Shift+KeyN',
    cinema: 'Alt+KeyC', casket: 'Alt+KeyX', odinsleep: 'Alt+KeyZ', art: 'Alt+KeyH',
    faster: 'Alt+Period', slower: 'Alt+Comma', ordinary: 'Alt+Shift+Digit0',
  };
  const DEFAULTS = {
    v: 1,
    // environment & motion
    env: 'golden', motion: 'auto', perf: 'balanced',
    storm: true, stormLevel: 'atmospheric', lightning: true, lightningRate: 'rare', stormQuiet: true, fps: 30,
    boot: true, bootVariant: 'auto', bifrost: true, realmNames: true, grain: .05, orrery: true,
    // characters & art
    art: true, hero: true, heroArt: 'auto', comicBackdrop: true,
    launcher: true, worthy: true, stormbreaker: true,
    companion: true, companionAnim: true, dialogue: 'sometimes', companionSize: 1, companionSide: 'right', companionOffset: 0,
    // feed
    cols: 0, thumbScale: 1.03, filter: '', muteChannels: '', hideShorts: false, shortsMode: 'show',
    hideHomeFeed: false, hideRelated: false, hideEndcards: false, hideComments: false, hoverChip: true,
    // viewing
    rememberSpeed: true, speed: 1, speedPresets: '1, 1.25, 1.5, 1.75, 2', console: true, progressMarks: true,
    cinema: false, cinemaDim: .9, casket: false, autoTheater: false, queueAutoplay: true, guardNotes: true,
    // accessibility
    plainType: false, contrast: false,
    // secrets
    eggs: true, mischief: true, ravens: true, sfx: false, spoilers: false,
    // system
    keys: DEFAULT_KEYS, assetBase: '',
  };
  const readCfg = (v) => { const c = Object.assign({}, DEFAULTS, v || {}); c.keys = Object.assign({}, DEFAULT_KEYS, c.keys || {}); return c; };
  let cfg = readCfg(store.read('config', {}));
  function setCfg(patch, { silent = false } = {}) {
    cfg = Object.assign({}, cfg, patch);
    store.write('config', cfg);
    applyConfig();
    emit('config', patch);
    if (!silent) emit('config:user', patch);
  }
  on('store:config', (v) => { cfg = readCfg(v); applyConfig(); emit('config', {}); });

  /** The eight realms of presentation. `art` picks the cinematic hero; `locked` ones are found, not given. */
  const ENVS = {
    golden:   { name: 'Golden Realm',              sub: 'Asgard at the hour of gold',                  art: 'mcu-carry' },
    thunder:  { name: 'God of Thunder',            sub: 'The storm comes forward',                     art: 'mcu-raise' },
    jim:      { name: 'Journey Into Mystery',      sub: 'Night-printed, ten cents, primary colours',  art: 'comic-thor' },
    king:     { name: 'The Last King',             sub: 'Ash, sunset, and a crown that endured',       art: 'mcu-raise', locked: 'king' },
    unworthy: { name: 'The Unworthy',              sub: 'Cold steel. No gold. An axe instead',         art: 'mcu-fly' },
    blake:    { name: 'The Mortal Physician',      sub: 'Minimal, quiet, fast — the low-power mode',   art: null },
    casket:   { name: 'Casket of Ancient Winters', sub: 'Rime, pale light, very little noise',          art: 'mcu-fly' },
    lastgod:  { name: 'The Last God',              sub: 'An absence of light',                          art: null, locked: 'lastgod' },
  };
  const unlocked = () => store.read('unlocks', {});
  const envAvailable = (k) => !ENVS[k].locked || cfg.spoilers || !!unlocked()[ENVS[k].locked];

  const PERF = {
    radiant:  { name: 'Radiant',  scale: .62, fps: 30, note: 'Highest-detail storm. Best on a discrete GPU.' },
    balanced: { name: 'Balanced', scale: .42, fps: 30, note: 'Default. Low-resolution storm, upscaled softly.' },
    frugal:   { name: 'Frugal',   scale: .28, fps: 20, note: 'For laptops on battery.' },
  };

  const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const motionLevel = () => (cfg.motion === 'auto' ? (mqReduce.matches ? 'reduced' : 'full') : cfg.motion);

  /** Effective settings: presets (the Mortal Physician, the Casket) override without overwriting your choices. */
  function eff() {
    const e = Object.assign({}, cfg);
    if (e.env === 'blake') Object.assign(e, { storm: false, art: false, companion: false, launcher: true, orrery: false, bifrost: false, boot: false, grain: 0, mischief: false });
    if (e.casket) Object.assign(e, { hideComments: true, hideRelated: true, hideEndcards: true, hideShorts: true, hideHomeFeed: true, companion: false, stormLevel: 'calm', lightning: false, orrery: false });
    if (motionLevel() === 'off') Object.assign(e, { storm: false, bifrost: false, boot: false, orrery: false, companionAnim: false });
    if (!envAvailable(e.env)) e.env = 'golden';
    return e;
  }

  /** The Nine Realms are a night archive: run YouTube's own dark token set so every
   *  first-party component, including those this theme never names, renders light-on-dark. */
  let darkGuard;
  function forceDark() {
    if (!root.hasAttribute('dark')) root.setAttribute('dark', '');
    if (!darkGuard) {
      darkGuard = new MutationObserver(() => { if (!root.hasAttribute('dark')) root.setAttribute('dark', ''); });
      darkGuard.observe(root, { attributes: true, attributeFilter: ['dark'] });
      life.add(() => darkGuard.disconnect());
    }
  }

  function applyConfig() {
    forceDark();
    const E = eff();
    const m = motionLevel();
    const classes = {
      'tn-js': true,
      'tn-motion-full': m === 'full', 'tn-motion-reduced': m === 'reduced', 'tn-motion-off': m === 'off',
      'tn-motion-forced': cfg.motion === 'full',
      'tn-no-art': !E.art, 'tn-no-storm': !E.storm, 'tn-cols': E.cols > 0,
      'tn-hide-shorts': E.hideShorts, 'tn-hide-home-feed': E.hideHomeFeed, 'tn-hide-related': E.hideRelated,
      'tn-hide-endcards': E.hideEndcards, 'tn-hide-comments': E.hideComments,
      'tn-cinema': E.cinema, 'tn-casket': E.casket, 'tn-plain': E.plainType, 'tn-contrast': E.contrast,
      'tn-orrery': E.orrery,
    };
    for (const [c, onOff] of Object.entries(classes)) root.classList.toggle(c, !!onOff);
    root.dataset.tnEnv = E.env;
    const vars = {
      '--tn-grain-o': String(E.grain), '--tn-thumb-scale': String(E.thumbScale), '--tn-cols': String(E.cols || 4),
      '--tn-cinema-dim': String(E.cinemaDim), '--tn-companion-scale': String(E.companionSize),
    };
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  }
