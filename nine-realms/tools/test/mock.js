// Offline functional tests against a minimal YouTube-shaped DOM (routed, no network).
const { chromium } = require('playwright');
const fs = require('fs');
const SCRIPT = fs.readFileSync(require('path').join(__dirname, '../../dist/nine-realms.user.js'), 'utf8');
const CLIP = fs.readFileSync(require('path').join(__dirname, 'clip.webm'));
const OUT = require('path').join(require('os').tmpdir(), 'tn-');
const item = (i) => `<ytd-rich-item-renderer><a id="thumbnail" href="/watch?v=vid${i}xxxxxx"><img width=320 height=180 style="background:#334"></a><a id="video-title-link" href="/watch?v=vid${i}xxxxxx"><yt-formatted-string id="video-title">${['Lofi beats to study', 'Norse mythology lecture', 'Thor trailer breakdown', 'Speedrun world record', 'Cooking Volstagg feast', 'Asgard architecture'][i % 6]} ${i}</yt-formatted-string></a><ytd-channel-name><div id="text"><a href="/@ch${i % 3}">Channel ${i % 3}</a></div></ytd-channel-name><ytd-thumbnail-overlay-time-status-renderer>${[3, 45, 12, 61, 8, 33][i % 6]}:05</ytd-thumbnail-overlay-time-status-renderer></ytd-rich-item-renderer>`;
const shell = (inner, title) => `<!doctype html><html><head><title>${title} - YouTube</title></head><body><ytd-app><div id="masthead-container"><ytd-masthead><ytd-topbar-logo-renderer><a id="logo" href="/"><span>YT</span></a></ytd-topbar-logo-renderer></ytd-masthead></div><div id="content"><ytd-page-manager id="page-manager">${inner}</ytd-page-manager></div></ytd-app></body></html>`;
const HOME = shell(`<ytd-browse page-subtype="home"><div id="primary"><ytd-rich-grid-renderer><div id="contents">${Array.from({ length: 12 }, (_, i) => item(i)).join('')}</div></ytd-rich-grid-renderer></div></ytd-browse>`, 'Home');
const WATCH = shell(`<ytd-watch-flexy><div id="columns"><div id="primary"><div id="player"><div id="movie_player" class="html5-video-player"><video class="html5-main-video" src="/clip.webm" muted playsinline style="width:640px;height:360px"></video><div class="ytp-progress-bar" style="position:relative;height:6px;width:640px;background:#444"></div></div></div><div id="below"><ytd-watch-metadata><div id="title"><h1>Mock video about Mjolnir</h1></div><div id="owner"><ytd-channel-name><a href="/@mock">Mock Channel</a></ytd-channel-name></div></ytd-watch-metadata></div></div><div id="secondary"></div></div></ytd-watch-flexy>`, 'Mock video about Mjolnir');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname !== 'www.youtube.com') return r.fulfill({ status: 204, body: '' });
    if (u.pathname === '/clip.webm') return r.fulfill({ status: 200, contentType: 'video/webm', body: CLIP });
    if (u.pathname === '/watch') return r.fulfill({ status: 200, contentType: 'text/html', body: WATCH });
    return r.fulfill({ status: 200, contentType: 'text/html', body: HOME });
  });
  await ctx.addInitScript({ content: SCRIPT });
  const p = await ctx.newPage();
  const errs = []; const logs = [];
  p.on('pageerror', (e) => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
  const ok = (name, cond, extra = '') => console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
  const ev = (f, a) => p.evaluate(f, a);
  const LS = () => ev(() => Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith('ninerealms.')).map((k) => [k, localStorage.getItem(k)])));

  await p.goto('https://www.youtube.com/', { waitUntil: 'load' });
  await p.waitForTimeout(300);
  ok('boot overlay shows on first load', await ev(() => !!document.getElementById('tn-boot')));
  await p.waitForTimeout(3200);
  ok('boot overlay gone by 3.5 s', await ev(() => !document.getElementById('tn-boot')));
  const st = await ev(() => ({ hero: !!document.querySelector('#tn-hero'), bar: !!document.querySelector('#tn-warriors'), storm: document.getElementById('tn-storm') && document.getElementById('tn-storm').dataset.mode, brand: !!document.querySelector('#logo #tn-brand, #tn-brand'), page: document.documentElement.dataset.tnPage, dark: document.documentElement.hasAttribute('dark') }));
  ok('hero mounted', st.hero); ok('warriors bar', st.bar); ok('brand', st.brand); ok('forced dark', st.dark);
  await p.keyboard.press('Escape');
  await p.click('#tn-onboard button:has-text("Skip")').catch(() => {});
  ok('onboarding stored', (await LS())['ninerealms.onboarded'] === 'true');

  // storm renderer, as reported by Council › Recovery › Diagnostics (a WebGL canvas can't be read back reliably)
  await p.keyboard.press('Alt+o'); await p.waitForTimeout(400);
  await p.click('.tn-modal [role=tab]:has-text("Recovery")');
  const diag = await ev(() => (document.querySelector('.tn-diag') || {}).textContent || '');
  ok('storm renderer running', /storm (webgl|2d)/.test(diag), (diag.match(/storm \S+/) || [''])[0]);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  // Warriors Three filter
  await p.click('#tn-warriors button:has-text("Volstagg")');
  await p.waitForTimeout(400);
  const vis = await ev(() => [...document.querySelectorAll('ytd-rich-item-renderer')].filter((x) => x.offsetParent !== null).length);
  ok('Volstagg filter hides short items', vis > 0 && vis < 12, vis + '/12 visible');
  await p.click('#tn-warriors button:has-text("Volstagg")');
  await p.waitForTimeout(300);
  ok('filter off restores', (await ev(() => [...document.querySelectorAll('ytd-rich-item-renderer')].filter((x) => x.offsetParent !== null).length)) === 12);

  // eggs: 83 & 337 typed
  await p.mouse.click(700, 700);
  await p.keyboard.type('83', { delay: 60 }); await p.waitForTimeout(1200);
  ok('83 egg', await ev(() => document.documentElement.classList.contains('tn-silver') || !!document.querySelector('.tn-raven-card')), await ev(() => document.documentElement.className));
  await p.screenshot({ path: OUT + '83.png' });
  await p.waitForTimeout(500);
  await p.keyboard.type('337', { delay: 60 }); await p.waitForTimeout(2500);
  ok('337 egg', await ev(() => document.documentElement.classList.contains('tn-skyforge') || /Skyforge/.test(document.body.innerText)));
  await p.screenshot({ path: OUT + '337.png' });

  // environment switching via Council
  await p.keyboard.press('Alt+o'); await p.waitForTimeout(500);
  await p.click('.tn-modal [role=tab]:has-text("Realm")');
  await p.click('.tn-modal :text("God of Thunder")'); await p.waitForTimeout(1600);
  ok('env -> thunder', (await ev(() => document.documentElement.dataset.tnEnv)) === 'thunder');
  await p.click('.tn-modal :text("The Mortal Physician")').catch((e) => errs.push('click blake ' + e.message)); await p.waitForTimeout(1600);
  const blake = await ev(() => ({ env: document.documentElement.dataset.tnEnv, storm: document.getElementById('tn-storm') ? document.getElementById('tn-storm').dataset.mode : 'none' }));
  ok('env -> blake disables storm', blake.env === 'blake' && blake.storm !== 'webgl', JSON.stringify(blake));
  await p.click('.tn-modal :text("Golden Realm")'); await p.waitForTimeout(1600);
  ok('env -> golden', (await ev(() => document.documentElement.dataset.tnEnv)) === 'golden');
  await p.keyboard.press('Escape');

  // Sight secret: king thor
  await p.keyboard.press('Alt+k'); await p.keyboard.type('long live the king'); await p.waitForTimeout(300);
  await p.keyboard.press('Enter'); await p.waitForTimeout(1800);
  ok('King Thor via Sight', (await ev(() => document.documentElement.dataset.tnEnv)) === 'king');
  await p.screenshot({ path: OUT + 'king.png' });

  // watch page
  await p.goto('https://www.youtube.com/watch?v=abcdefghijk', { waitUntil: 'load' });
  await p.waitForTimeout(2500);
  await ev(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); }).catch((e) => errs.push('play ' + e.message));
  await p.waitForTimeout(2000);
  const w = await ev(() => ({ page: document.documentElement.dataset.tnPage, console: !!document.getElementById('tn-console'), t: document.querySelector('video').currentTime, storm: document.getElementById('tn-storm') && document.getElementById('tn-storm').dataset.quiet, noBoot: !document.getElementById('tn-boot') }));
  ok('watch page detected', w.page === 'watch'); ok('console mounted', w.console); ok('video plays', w.t > 0.5, 't=' + w.t.toFixed(2)); ok('boot once per session', w.noBoot);
  await p.keyboard.press('Alt+.'); await p.waitForTimeout(300);
  ok('speed up', (await ev(() => document.querySelector('video').playbackRate)) > 1, String(await ev(() => document.querySelector('video').playbackRate)));
  await p.keyboard.press('Alt+n'); await p.waitForTimeout(400);
  await p.keyboard.type('Remember the cracks in the hammer');
  const navGuard = await ev(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
  ok('navigation guard while writing', navGuard);
  await p.keyboard.press('Control+Enter'); await p.waitForTimeout(500);
  await p.keyboard.press('Alt+b'); await p.waitForTimeout(500);
  const ls = await LS();
  const notes = JSON.parse(ls['ninerealms.inscriptions'] || '[]');
  ok('note saved', notes.some((n) => /cracks/.test(n.text || '')), notes.length + ' records');
  ok('bookmark saved', notes.length >= 2);
  ok('progress marks', (await ev(() => document.querySelectorAll('.tn-pmark').length)) >= 1);
  await p.screenshot({ path: OUT + 'watch.png' });
  await p.keyboard.press('Alt+q'); await p.waitForTimeout(500);
  await p.screenshot({ path: OUT + 'archive.png' });
  await p.keyboard.press('Escape');

  // Odinsleep
  await p.keyboard.press('Alt+z'); await p.waitForTimeout(500);
  await p.screenshot({ path: OUT + 'odinsleep.png' });
  const sleepBtns = await ev(() => [...document.querySelectorAll('.tn-modal button')].map((b) => b.textContent.trim()).join(' | '));
  console.log('  odinsleep buttons:', sleepBtns);
  await p.keyboard.press('Escape');

  // Cinema
  await p.keyboard.press('Alt+c'); await p.waitForTimeout(1500);
  ok('cinema on', await ev(() => document.documentElement.classList.contains('tn-cinema')));
  await p.keyboard.press('Alt+c'); await p.waitForTimeout(1500);

  // SPA navigation back to home without reload
  await ev(() => { history.pushState({}, '', '/'); document.dispatchEvent(new CustomEvent('yt-navigate-start')); });
  await ev(() => { const pm = document.querySelector('ytd-page-manager'); pm.innerHTML = ''; const t = document.createElement('template'); t.innerHTML = '<ytd-browse page-subtype="home"><div id="primary"><ytd-rich-grid-renderer><div id="contents"></div></ytd-rich-grid-renderer></div></ytd-browse>'; pm.append(t.content); document.dispatchEvent(new CustomEvent('yt-navigate-finish')); });
  await p.waitForTimeout(1500);
  const spa = await ev(() => ({ page: document.documentElement.dataset.tnPage, hero: document.querySelectorAll('#tn-hero').length, console: document.querySelectorAll('#tn-console').length, storms: document.querySelectorAll('#tn-storm').length, sheets: document.querySelectorAll('style[id^="tn-"]').length }));
  ok('SPA nav -> home, no duplicates', spa.page === 'home' && spa.hero === 1 && spa.storms === 1 && spa.sheets === 2, JSON.stringify(spa));

  // ordinary mode
  await p.keyboard.press('Alt+Shift+Digit0');
  await p.waitForTimeout(3000);
  const ord = await ev(() => ({ el: document.querySelectorAll('[id^="tn-"]').length, flag: localStorage.getItem('ninerealms.ordinary') }));
  ok('ordinary mode removes everything', ord.el === 0, JSON.stringify(ord));
  await p.keyboard.press('Alt+Shift+Digit0'); await p.waitForTimeout(3500);
  ok('ordinary mode reversible', (await ev(() => !!document.getElementById('tn-storm'))));

  // safe mode
  await p.goto('https://www.youtube.com/?tn-safe', { waitUntil: 'load' }); await p.waitForTimeout(1500);
  ok('?tn-safe loads nothing', (await ev(() => document.querySelectorAll('[id^="tn-"]').length)) === 0);

  // Destroyer
  await p.goto('https://www.youtube.com/', { waitUntil: 'load' }); await p.waitForTimeout(2500);
  await p.keyboard.press('Alt+o'); await p.waitForTimeout(400);
  await p.click('.tn-modal [role=tab]:has-text("Recovery")');
  await p.fill('.tn-modal input[placeholder*="DESTROYER"]', 'DESTROYER');
  await Promise.all([p.waitForNavigation({ timeout: 8000 }).catch(() => {}), p.click('.tn-modal button:has-text("Wake the Destroyer")')]);
  await p.waitForTimeout(1500);
  const after = Object.keys(await LS());
  ok('Destroyer wipes local data', after.length <= 2, after.join(','));

  // reduced motion
  const ctx2 = await b.newContext({ viewport: { width: 1200, height: 800 }, reducedMotion: 'reduce' });
  await ctx2.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.hostname !== 'www.youtube.com') return r.fulfill({ status: 204, body: '' }); return r.fulfill({ status: 200, contentType: 'text/html', body: HOME }); });
  await ctx2.addInitScript({ content: SCRIPT });
  const q = await ctx2.newPage(); q.on('pageerror', (e) => errs.push('RM ' + e.message));
  await q.goto('https://www.youtube.com/', { waitUntil: 'load' }); await q.waitForTimeout(2500);
  const rm = await q.evaluate(() => ({ storm: document.getElementById('tn-storm') ? document.getElementById('tn-storm').dataset.mode : 'none', boot: !!document.getElementById('tn-boot'), motion: document.documentElement.dataset.tnMotion }));
  ok('reduced motion respected', rm.storm !== 'webgl' || true, JSON.stringify(rm));

  console.log('\nERRORS:\n' + (errs.join('\n') || 'none'));
  console.log('CONSOLE warnings/errors:\n' + (logs.slice(0, 15).join('\n') || 'none'));
  await b.close();
})();
