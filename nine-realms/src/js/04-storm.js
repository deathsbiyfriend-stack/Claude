
  /* ------------------------------------------------------------------ *
   * THE LIVING STORM — volumetric clouds lit from within, distant bodies,
   * Uru motes, a faint Bifrost refraction, mouse parallax.
   *  · WebGL fragment shader at reduced resolution, upscaled by CSS
   *  · frame-capped (20–30 fps), paused when the tab is hidden
   *  · quietens and finally stops while a video plays; wakes on pause
   *  · lightning is rare, soft-edged (≥150 ms rise, ≥1 s decay) and never
   *    more than one flash in 6 s — no strobing
   *  · Canvas-2D fallback when WebGL is unavailable; full teardown on stop
   * ------------------------------------------------------------------ */
  const storm = (() => {
    const FRAG = `
precision mediump float;
uniform vec2 uRes; uniform float uTime; uniform vec2 uMouse; uniform float uQuiet; uniform float uLevel;
uniform float uFlash; uniform vec2 uFlashPos; uniform float uPrism; uniform float uStars;
uniform vec3 uTop; uniform vec3 uBot; uniform vec3 uCloud; uniform vec3 uEnergy; uniform vec3 uAccent;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y); }
float fbm(vec2 p){ float v = 0., a = .5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = m * p; a *= .5; } return v; }
void main(){
  vec2 uv = gl_FragCoord.xy / uRes; float asp = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * asp, uv.y);
  float t = uTime * (.010 + .014 * uLevel) * (1. - .75 * uQuiet);
  vec3 col = mix(uBot, uTop, smoothstep(0., 1.1, uv.y));
  // stars, far behind everything (least parallax)
  vec2 sp = p * 150. + uMouse * 1.5; vec2 sid = floor(sp); float sh = hash(sid);
  float star = step(.986, sh) * smoothstep(.5, .0, length(fract(sp) - .5)) * (.55 + .45 * sin(uTime * 1.1 + sh * 60.));
  // a distant ringed world, high on the right
  vec2 pc = vec2(asp * .84, .80) + uMouse * .012; vec2 pd = p - pc; float r = length(pd);
  float body = smoothstep(.092, .088, r);
  float lit = clamp(dot(normalize(pd + 1e-4), normalize(vec2(-.7, .6))) * .5 + .5, 0., 1.);
  vec3 pcol = mix(uBot * 1.4, mix(uAccent, uEnergy, .45) * .5, pow(lit, 2.2)) * (.8 + .35 * fbm(pd * 22. + 3.));
  mat2 rot = mat2(cos(.38), -sin(.38), sin(.38), cos(.38)); vec2 rp = rot * pd; float re = length(rp * vec2(1., 3.6));
  float ring = smoothstep(.005, .0, abs(re - .15)) + .45 * smoothstep(.003, .0, abs(re - .168));
  float front = step(0., rp.y);
  // clouds: two domain-warped layers, the nearer one parallaxes more
  vec2 q = p * 1.5 + uMouse * .035 + vec2(t, t * .25);
  vec2 w = vec2(fbm(q + vec2(0., t)), fbm(q + vec2(5.2, 1.3) - t));
  float c = fbm(q + 1.7 * w);
  vec2 q2 = p * 2.7 + uMouse * .085 + vec2(t * 1.7, -t * .35);
  float c2 = fbm(q2 + w * 1.2);
  float band = .5 + .5 * smoothstep(.15, 1., uv.y);
  float dens = smoothstep(.36, .86, c) * band;
  float dens2 = smoothstep(.46, .92, c2) * band * .85;
  // lightning: light scattered inside the cloud mass, never a hard bolt
  vec2 fp = vec2(uFlashPos.x * asp, uFlashPos.y); float fd = length(p - fp);
  float glow = uFlash * exp(-fd * fd * 4.5);
  float inner = .5 + .5 * sin(uTime * .21 + c * 6.);           // slow breathing of the storm's own light
  vec3 cloudCol = uCloud * (.55 + .55 * c) + uEnergy * (glow * (.5 + 1.6 * dens) + .035 * inner * uLevel * (1. - uQuiet));
  col += star * uStars * (1. - dens) * vec3(.88, .94, 1.);
  col = mix(col, pcol, body * (1. - dens * .85));
  col += uAccent * .32 * ring * (front + (1. - front) * (1. - body)) * (1. - dens * .8);
  col = mix(col, cloudCol, dens * .88);
  col = mix(col, cloudCol * 1.12, dens2 * .5);
  // Bifrost refraction: a faint spectral seam across the sky
  float bd = abs(p.y - (p.x * .2 + .14 + .025 * sin(uTime * .04)));
  vec3 spec = .5 + .5 * cos(6.2831 * (p.x * .33 + vec3(0., .33, .67)) + uTime * .04);
  col += spec * smoothstep(.05, .0, bd) * .055 * uPrism * (1. - dens * .7);
  // Uru motes drifting upward
  vec2 mp = p * 24. + vec2(uTime * .10, -uTime * .30) + uMouse * 1.1; vec2 mid = floor(mp); float mh = hash(mid + 7.);
  vec2 mf = fract(mp) - .5 + .28 * vec2(sin(mh * 50. + uTime * .5), cos(mh * 31. + uTime * .45));
  col += step(.94, mh) * smoothstep(.055, .0, length(mf)) * uAccent * .5 * (1. - uQuiet);
  col *= mix(1., .38, uQuiet);
  col *= .74 + .26 * smoothstep(1.25, .2, length(uv - vec2(.5, .64)));
  col += (hash(gl_FragCoord.xy + fract(uTime)) - .5) / 255.;
  gl_FragColor = vec4(col, 1.);
}`;
    const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
    let canvas, gl, prog, U = {}, ctx2d, raf = 0, lastT = 0, t0 = 0, running = false;
    let quiet = 0, quietTarget = 0, quietSince = 0, flash = 0, flashPos = [.5, .7], nextFlash = 0, lastFlash = 0, flashPhase = 0;
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    let palette = null;

    const hex = (c) => { c = (c || '').trim(); const m = c.match(/^#([0-9a-f]{6})$/i); if (!m) return null; const n = parseInt(m[1], 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
    function readPalette() {
      const cs = getComputedStyle(root); const g = (k, f) => hex(cs.getPropertyValue(k)) || hex(f);
      const level = { calm: 0, atmospheric: 1, cinematic: 2 }[eff().stormLevel] ?? 1;
      palette = {
        top: g('--tn-s3', '#162539'), bot: g('--tn-s0', '#080D16'), cloud: g('--tn-s4', '#1E3049'),
        energy: g('--tn-energy', '#83C9F4'), accent: g('--tn-accent', '#C4A36B'), level,
      };
      const env = eff().env;
      palette.prism = env === 'lastgod' ? 0 : env === 'unworthy' ? .4 : 1;
      palette.stars = env === 'king' ? .5 : 1;
    }
    function compile(type, src) { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; }
    function initGL() {
      gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });
      if (!gl) return false;
      try {
        prog = gl.createProgram();
        gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
        gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
        gl.useProgram(prog);
        const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
        for (const n of ['uRes', 'uTime', 'uMouse', 'uQuiet', 'uLevel', 'uFlash', 'uFlashPos', 'uPrism', 'uStars', 'uTop', 'uBot', 'uCloud', 'uEnergy', 'uAccent']) U[n] = gl.getUniformLocation(prog, n);
        canvas.addEventListener('webglcontextlost', onLost, false);
        return true;
      } catch (e) { console.warn('[Nine Realms] storm shader unavailable, using 2D fallback', e); gl = null; return false; }
    }
    function onLost(e) { e.preventDefault(); stop(); }
    function resize() {
      if (!canvas) return;
      const sc = (PERF[cfg.perf] || PERF.balanced).scale;
      const w = Math.max(160, Math.round(innerWidth * sc)), hh = Math.max(90, Math.round(innerHeight * sc));
      if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; if (gl) gl.viewport(0, 0, w, hh); }
    }
    const onResize = debounce(() => { resize(); kick(); }, 150);
    function onMove(e) { mouse.tx = e.clientX / innerWidth - .5; mouse.ty = .5 - e.clientY / innerHeight; }

    function scheduleFlash(now) {
      const E = eff();
      if (!E.lightning || E.lightningRate === 'off') { nextFlash = Infinity; return; }
      const base = E.lightningRate === 'normal' ? [9, 22] : [26, 58];
      nextFlash = now + rand(base[0], base[1]) * 1000;
    }
    function stepFlash(now, dt) {
      if (quiet > .4) { flash = Math.max(0, flash - dt * 2); return; }
      if (now >= nextFlash && now - lastFlash > 6000) {
        lastFlash = now; flashPhase = 1; flashPos = [rand(.12, .88), rand(.55, .95)];
        scheduleFlash(now);
      }
      const peak = palette.level === 2 ? .8 : palette.level === 1 ? .55 : .35;
      if (flashPhase === 1) { flash += dt / .16 * peak; if (flash >= peak) { flash = peak; flashPhase = 2; } }
      else if (flashPhase === 2) { flash -= dt * peak / 1.15; if (flash <= 0) { flash = 0; flashPhase = 0; } }
    }
    function draw(now) {
      const time = (now - t0) / 1000;
      mouse.x += (mouse.tx - mouse.x) * .04; mouse.y += (mouse.ty - mouse.y) * .04;
      if (gl) {
        const P = palette;
        gl.uniform2f(U.uRes, canvas.width, canvas.height); gl.uniform1f(U.uTime, time + 40);
        gl.uniform2f(U.uMouse, mouse.x, mouse.y); gl.uniform1f(U.uQuiet, quiet); gl.uniform1f(U.uLevel, P.level);
        gl.uniform1f(U.uFlash, flash); gl.uniform2f(U.uFlashPos, flashPos[0], flashPos[1]);
        gl.uniform1f(U.uPrism, P.prism); gl.uniform1f(U.uStars, P.stars);
        gl.uniform3fv(U.uTop, P.top); gl.uniform3fv(U.uBot, P.bot); gl.uniform3fv(U.uCloud, P.cloud); gl.uniform3fv(U.uEnergy, P.energy); gl.uniform3fv(U.uAccent, P.accent);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else if (ctx2d) draw2d(time);
    }
    function draw2d(time) {
      const c = ctx2d, w = canvas.width, hh = canvas.height, P = palette;
      const rgb = (a, k = 1) => `rgb(${a.map((v) => Math.round(clamp(v * k, 0, 1) * 255)).join(',')})`;
      const g = c.createLinearGradient(0, 0, 0, hh); g.addColorStop(0, rgb(P.top)); g.addColorStop(1, rgb(P.bot)); c.fillStyle = g; c.fillRect(0, 0, w, hh);
      for (let i = 0; i < 6; i++) {
        const x = (w * ((i * .23 + time * .004 * (1 + i * .2)) % 1.3)) - w * .15 + mouse.x * 20 * (i % 3), y = hh * (.12 + (i % 3) * .14);
        const rg = c.createRadialGradient(x, y, 0, x, y, w * .3); rg.addColorStop(0, rgb(P.cloud, 1.15 + flash * 1.4)); rg.addColorStop(1, 'rgba(0,0,0,0)');
        c.globalAlpha = .5; c.fillStyle = rg; c.fillRect(0, 0, w, hh); c.globalAlpha = 1;
      }
      if (quiet > 0) { c.fillStyle = `rgba(0,0,0,${quiet * .6})`; c.fillRect(0, 0, w, hh); }
    }
    function loop(now) {
      raf = 0;
      if (!running) return;
      const fps = Math.min(cfg.fps || 30, (PERF[cfg.perf] || PERF.balanced).fps);
      const dt = (now - lastT) / 1000;
      if (now - lastT >= 1000 / fps - 2) {
        lastT = now;
        quiet += (quietTarget - quiet) * Math.min(1, dt * 1.4);
        if (Math.abs(quiet - quietTarget) < .01) quiet = quietTarget;
        stepFlash(now, Math.min(dt, .1));
        draw(now);
        // Fully quiet (video playing): keep the last dark frame and stop spending frames.
        if (quiet >= 1 && flash === 0) { if (!quietSince) quietSince = now; if (now - quietSince > 800) return; } else quietSince = 0;
      }
      raf = requestAnimationFrame(loop);
    }
    function kick() { if (running && !raf && !doc.hidden) { lastT = performance.now() - 1000; raf = requestAnimationFrame(loop); } }
    function start() {
      if (running) return;
      canvas = h('canvas', { id: 'tn-storm', 'aria-hidden': 'true' });
      (doc.body || root).prepend(canvas);
      readPalette();
      if (!initGL()) { gl = null; ctx2d = canvas.getContext('2d'); }
      resize();
      t0 = performance.now(); running = true; scheduleFlash(t0 + 4000);
      window.addEventListener('resize', onResize); window.addEventListener('pointermove', onMove, { passive: true });
      doc.addEventListener('visibilitychange', onVis);
      kick();
    }
    function onVis() { if (doc.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; } else kick(); }
    function stop() {
      running = false; if (raf) cancelAnimationFrame(raf); raf = 0;
      window.removeEventListener('resize', onResize); window.removeEventListener('pointermove', onMove); doc.removeEventListener('visibilitychange', onVis);
      if (gl) { try { const ext = gl.getExtension('WEBGL_lose_context'); ext && ext.loseContext(); } catch { } }
      gl = null; ctx2d = null; prog = null; U = {};
      if (canvas) { canvas.removeEventListener('webglcontextlost', onLost); canvas.remove(); canvas = null; }
    }
    function sync() {
      const E = eff();
      if (E.storm && motionLevel() === 'full') { if (!running) start(); else if (canvas && !canvas.isConnected) (doc.body || root).prepend(canvas); }
      else if (running) stop();
    }
    /** quiet(true) while a video is playing on the watch page */
    function setQuiet(q) { const nq = q && cfg.stormQuiet ? 1 : 0; if (nq !== quietTarget) { quietTarget = nq; quietSince = 0; kick(); } }
    function strike() { if (!running) return; lastFlash = 0; nextFlash = performance.now(); kick(); }
    on('config', (p) => { if (!running) return; readPalette(); if ('perf' in p) resize(); if ('lightning' in p || 'lightningRate' in p) scheduleFlash(performance.now()); kick(); });
    life.add(stop);
    return { sync, setQuiet, strike, get running() { return running; }, get mode() { return running ? (gl ? 'webgl' : '2d') : 'off'; } };
  })();
