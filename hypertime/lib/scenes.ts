/**
 * The animated scenes sold for profiles, drawn on a canvas. `create` lays the scene out for one size and
 * returns a function that draws a frame: `t` is seconds since it started, `dt` seconds since the last frame.
 * Called once with dt 0 it gives a still picture, which is what people who turn motion off see.
 */
type Draw = (ctx: CanvasRenderingContext2D, t: number, dt: number) => void;
type Rgb = [number, number, number];
type SceneSpec = {
  /** Behind the canvas when there is no banner picture. */
  sky: string;
  /** Used until the player picks an accent colour of their own. */
  tint: Rgb;
  create: (w: number, h: number, tint: Rgb) => Draw;
};

const TAU = Math.PI * 2;
const between = (a: number, b: number) => a + Math.random() * (b - a);
const rgba = ([r, g, b]: Rgb, a: number) => `rgba(${r},${g},${b},${a})`;
const many = <T>(count: number, make: (i: number) => T) => Array.from({ length: Math.round(count) }, (_, i) => make(i));
/** One particle for so many square pixels, within limits that keep phones cool. */
const crowd = (w: number, h: number, each: number, max: number) => Math.max(14, Math.min(max, (w * h) / each));
const lighten = (c: Rgb, by: number): Rgb => [c[0] + (255 - c[0]) * by, c[1] + (255 - c[1]) * by, c[2] + (255 - c[2]) * by].map(Math.round) as Rgb;

type Points = [number, number][];
/** A jagged line from a to b, with a couple of forks coming off it. */
function bolt(x1: number, y1: number, x2: number, y2: number, rough: number): Points[] {
  const path = (ax: number, ay: number, bx: number, by: number, r: number): Points => {
    let line: Points = [[ax, ay], [bx, by]];
    // Halve every piece and knock its middle out of line, less each time.
    for (let off = r; line.length < 34; off *= 0.55)
      line = line.flatMap((p, i): Points => (i === 0 ? [p] : [[(line[i - 1][0] + p[0]) / 2 + between(-off, off), (line[i - 1][1] + p[1]) / 2 + between(-off, off)], p]));
    return line;
  };
  const main = path(x1, y1, x2, y2, rough);
  const forks = [0.35, 0.62].map((at) => {
    const [x, y] = main[Math.floor(main.length * at)];
    return path(x, y, x + (x2 - x1) * between(0.12, 0.24) + between(-rough, rough), y + (y2 - y1) * between(0.12, 0.24) + between(-rough, rough) * 1.4, rough * 0.45);
  });
  return [main, ...forks];
}
function strokeBolt(ctx: CanvasRenderingContext2D, bolts: Points[], color: Rgb, alpha: number, width: number) {
  ctx.lineJoin = ctx.lineCap = "round";
  bolts.forEach((points, fork) => {
    const line = new Path2D();
    points.forEach(([x, y], i) => (i === 0 ? line.moveTo(x, y) : line.lineTo(x, y)));
    const w = fork === 0 ? width : width * 0.55;
    // Wide and faint to narrow and bright, which reads as light instead of a drawn line.
    for (const [spread, strength] of [[11, 0.07], [6, 0.13], [3, 0.3]]) {
      ctx.strokeStyle = rgba(color, alpha * strength);
      ctx.lineWidth = w * spread;
      ctx.stroke(line);
    }
    ctx.strokeStyle = rgba(lighten(color, 0.8), alpha);
    ctx.lineWidth = w;
    ctx.stroke(line);
  });
}

const rain: SceneSpec = {
  sky: "linear-gradient(#0a1026, #1d2b50 70%, #2b3c66)",
  tint: [150, 180, 255],
  create(w, h, tint) {
    const drops = many(crowd(w, h, 850, 300), () => ({ x: between(0, w * 1.2), y: between(-h, h), z: between(0.45, 1) }));
    let next = between(2, 4);
    let flash = { at: -9, points: bolt(0, 0, 0, 0, 0) };
    return (ctx, t, dt) => {
      const since = t - flash.at;
      if (t > next) {
        const x = between(w * 0.15, w * 0.85);
        flash = { at: t, points: bolt(x, 0, x + between(-60, 60), h * between(0.55, 0.85), 22) };
        // Never more than one flash in seven seconds, and a dim one, so it is safe for everybody.
        next = t + between(7, 12);
      } else if (since < 0.6) {
        ctx.fillStyle = rgba([190, 210, 255], 0.14 * (1 - since / 0.6));
        ctx.fillRect(0, 0, w, h);
        strokeBolt(ctx, flash.points, tint, 0.7 * (1 - since / 0.6), 1.4);
      }
      ctx.lineCap = "round";
      for (const d of drops) {
        d.y += dt * 1050 * d.z;
        d.x -= dt * 190 * d.z;
        if (d.y > h + 20) Object.assign(d, { x: between(0, w * 1.2), y: between(-60, -10) });
        const length = 24 * d.z;
        ctx.strokeStyle = `rgba(206,220,255,${0.55 * d.z})`;
        ctx.lineWidth = 1.5 * d.z;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - length * 0.18, d.y + length);
        ctx.stroke();
      }
    };
  },
};

const embers: SceneSpec = {
  sky: "linear-gradient(#0d0713, #2a0a14 60%, #611416)",
  tint: [255, 112, 32],
  create(w, h, tint) {
    const make = () => ({ x: between(0, w), y: h + between(0, 30), r: between(0.8, 2.6), up: between(22, 70), sway: between(8, 26), phase: between(0, TAU), life: between(0.55, 1) });
    const sparks = many(crowd(w, h, 1900, 170), () => ({ ...make(), y: between(0, h) }));
    const hot = lighten(tint, 0.45);
    return (ctx, t, dt) => {
      const glow = ctx.createLinearGradient(0, h, 0, h * 0.35);
      glow.addColorStop(0, rgba(tint, 0.3 + 0.07 * Math.sin(t * 1.7)));
      glow.addColorStop(1, rgba(tint, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      for (const s of sparks) {
        s.y -= s.up * dt;
        if (s.y < h * (1 - s.life) - 10) Object.assign(s, make());
        const x = s.x + Math.sin(t * 1.3 + s.phase) * s.sway;
        // They cool as they climb.
        const heat = Math.max(0, Math.min(1, (s.y - h * (1 - s.life)) / (h * 0.5))) * (0.7 + 0.3 * Math.sin(t * 9 + s.phase));
        ctx.fillStyle = rgba(tint, 0.2 * heat);
        ctx.beginPath();
        ctx.arc(x, s.y, s.r * 3.4, 0, TAU);
        ctx.fill();
        ctx.fillStyle = rgba(hot, heat);
        ctx.beginPath();
        ctx.arc(x, s.y, s.r, 0, TAU);
        ctx.fill();
      }
    };
  },
};

const feathers: SceneSpec = {
  sky: "linear-gradient(#2b0d1c, #8d2320 62%, #d9702b)",
  tint: [255, 190, 120],
  create(w, h, tint) {
    const make = () => ({ x: between(-20, w + 20), y: between(-90, -30), size: between(26, 58), fall: between(16, 34), sway: between(18, 46), pace: between(0.5, 1), phase: between(0, TAU), turn: between(-0.5, 0.5) });
    const falling = many(Math.max(8, Math.min(22, (w * h) / 13000)), () => ({ ...make(), y: between(-20, h) }));
    return (ctx, t, dt) => {
      for (const f of falling) {
        f.y += f.fall * dt;
        if (f.y > h + f.size) Object.assign(f, make());
        const swing = Math.sin(t * f.pace + f.phase);
        const s = f.size;
        ctx.save();
        ctx.translate(f.x + swing * f.sway, f.y);
        ctx.rotate(1.2 + f.turn + Math.cos(t * f.pace + f.phase) * 0.55);
        // Turning edge-on as it swings is most of what makes it read as a feather.
        ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(t * f.pace * 0.7 + f.phase)));
        ctx.beginPath();
        ctx.moveTo(-s * 0.5, 0);
        ctx.quadraticCurveTo(-s * 0.2, -s * 0.21, s * 0.2, -s * 0.17);
        ctx.quadraticCurveTo(s * 0.43, -s * 0.12, s * 0.52, 0);
        ctx.quadraticCurveTo(s * 0.34, s * 0.15, s * 0.12, s * 0.14);
        ctx.lineTo(s * 0.06, s * 0.05);
        ctx.lineTo(-s * 0.02, s * 0.15);
        ctx.quadraticCurveTo(-s * 0.32, s * 0.13, -s * 0.5, 0);
        ctx.fillStyle = "#0c0a14";
        ctx.fill();
        ctx.strokeStyle = rgba(tint, 0.4);
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-s * 0.68, s * 0.02);
        ctx.quadraticCurveTo(0, -s * 0.04, s * 0.46, 0);
        ctx.strokeStyle = rgba(tint, 0.6);
        ctx.stroke();
        ctx.restore();
      }
    };
  },
};

const speed: SceneSpec = {
  sky: "linear-gradient(100deg, #3a0610, #7d0f1c 45%, #2a0a2e)",
  tint: [255, 206, 48],
  create(w, h, tint) {
    const streaks = many(crowd(w, h, 2600, 110), () => ({ x: between(0, w), y: between(0, h), z: between(0.3, 1) }));
    type Arc = { at: number; points: ReturnType<typeof bolt> };
    const strike = (at: number): Arc => {
      const y = between(h * 0.12, h * 0.88);
      const x = between(-w * 0.1, w * 0.45);
      return { at, points: bolt(x, y, x + w * between(0.4, 0.75), y + between(-h * 0.2, h * 0.2), h * 0.13) };
    };
    // Already part way through when the picture is a still one.
    let arcs: Arc[] = [strike(-0.12), strike(0.6)];
    return (ctx, t, dt) => {
      ctx.lineCap = "round";
      for (const s of streaks) {
        s.x -= dt * (700 + 1500 * s.z);
        const length = 60 + 190 * s.z;
        if (s.x < -length) Object.assign(s, { x: w + between(0, 200), y: between(0, h) });
        const fade = ctx.createLinearGradient(s.x, 0, s.x + length, 0);
        fade.addColorStop(0, rgba(lighten(tint, 0.5), 0.5 * s.z));
        fade.addColorStop(1, rgba(tint, 0));
        ctx.strokeStyle = fade;
        ctx.lineWidth = 2.4 * s.z;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x + length, s.y);
        ctx.stroke();
      }
      arcs = arcs.map((a) => (t - a.at > 0.5 ? strike(t + between(0.3, 1.6)) : a));
      for (const a of arcs) if (t >= a.at) strokeBolt(ctx, a.points, tint, 1 - (t - a.at) / 0.5, 1.7);
    };
  },
};

const stars: SceneSpec = {
  sky: "radial-gradient(120% 140% at 78% 20%, #3a2470, #141544 45%, #060818)",
  tint: [170, 190, 255],
  create(w, h, tint) {
    const field = many(crowd(w, h, 700, 340), () => ({ x: between(0, w), y: between(0, h), z: Math.random() ** 2, phase: between(0, TAU) }));
    let fall = { at: 3, x: w * 0.7, y: h * 0.1 };
    return (ctx, t, dt) => {
      for (const s of field) {
        s.x -= dt * (2 + 9 * s.z);
        if (s.x < -3) s.x = w + 3;
        ctx.fillStyle = rgba(s.z > 0.5 ? lighten(tint, 0.6) : tint, (0.35 + 0.65 * s.z) * (0.72 + 0.28 * Math.sin(t * (0.8 + s.z * 2) + s.phase)));
        ctx.beginPath();
        ctx.arc(s.x, s.y, 0.6 + 1.3 * s.z, 0, TAU);
        ctx.fill();
      }
      const since = t - fall.at;
      if (since > 0.9) fall = { at: t + between(3, 7), x: between(w * 0.35, w), y: between(0, h * 0.35) };
      else if (since > 0) {
        const x = fall.x - since * 420;
        const y = fall.y + since * 150;
        const tail = ctx.createLinearGradient(x, y, x + 110, y - 39);
        tail.addColorStop(0, rgba([255, 255, 255], 0.9 * Math.sin((since / 0.9) * Math.PI)));
        tail.addColorStop(1, rgba(tint, 0));
        ctx.strokeStyle = tail;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 110, y - 39);
        ctx.stroke();
      }
    };
  },
};

const lantern: SceneSpec = {
  sky: "radial-gradient(90% 130% at 74% 60%, #12301f, #081a16 55%, #05090f)",
  tint: [56, 230, 120],
  create(w, h, tint) {
    const cx = w * 0.74;
    const cy = h * 0.56;
    const reach = Math.hypot(w * 0.6, h);
    const motes = many(crowd(w, h, 9000, 50), () => ({ x: between(0, w), y: between(0, h), r: between(0.6, 1.9), up: between(5, 18), phase: between(0, TAU) }));
    return (ctx, t, dt) => {
      ctx.globalCompositeOperation = "lighter";
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, h * 0.75);
      core.addColorStop(0, rgba(tint, 0.55 + 0.1 * Math.sin(t * 2)));
      core.addColorStop(0.35, rgba(tint, 0.16));
      core.addColorStop(1, rgba(tint, 0));
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 5; i++) {
        const p = (t * 0.13 + i / 5) % 1;
        ctx.strokeStyle = rgba(tint, 0.75 * (1 - p) ** 1.6);
        ctx.lineWidth = 1.5 + 9 * p;
        ctx.beginPath();
        ctx.arc(cx, cy, 14 + reach * p, 0, TAU);
        ctx.stroke();
      }
      for (const m of motes) {
        m.y -= m.up * dt;
        if (m.y < -4) Object.assign(m, { x: between(0, w), y: h + 4 });
        ctx.fillStyle = rgba(lighten(tint, 0.4), 0.45 + 0.35 * Math.sin(t * 2 + m.phase));
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, TAU);
        ctx.fill();
      }
    };
  },
};

const bubbles: SceneSpec = {
  sky: "linear-gradient(#1a86a8, #0d4a78 45%, #071d42)",
  tint: [150, 230, 255],
  create(w, h, tint) {
    const make = () => ({ x: between(0, w), y: h + between(5, 50), r: between(2, 9), up: between(20, 48), phase: between(0, TAU) });
    const rising = many(crowd(w, h, 5200, 60), () => ({ ...make(), y: between(0, h) }));
    const shafts = many(5, (i) => ({ x: (w * (i + 0.5)) / 5 + between(-30, 30), width: between(24, 70), phase: between(0, TAU) }));
    return (ctx, t, dt) => {
      for (const s of shafts) {
        const x = s.x + Math.sin(t * 0.35 + s.phase) * 26;
        const light = ctx.createLinearGradient(0, 0, 0, h);
        light.addColorStop(0, rgba(tint, 0.24 + 0.08 * Math.sin(t * 0.8 + s.phase)));
        light.addColorStop(1, rgba(tint, 0));
        ctx.fillStyle = light;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + s.width, 0);
        ctx.lineTo(x + s.width * 2.1 - h * 0.35, h);
        ctx.lineTo(x - s.width - h * 0.35, h);
        ctx.fill();
      }
      for (const b of rising) {
        b.y -= (b.up + b.r * 3) * dt;
        if (b.y < -12) Object.assign(b, make());
        const x = b.x + Math.sin(t * 1.6 + b.phase) * 6;
        ctx.fillStyle = rgba(tint, 0.1);
        ctx.strokeStyle = rgba(lighten(tint, 0.5), 0.6);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, b.y, b.r, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.85)";
        ctx.beginPath();
        ctx.arc(x, b.y, b.r * 0.62, 3.5, 4.5);
        ctx.stroke();
      }
    };
  },
};

const snow: SceneSpec = {
  sky: "linear-gradient(#152a5c, #3f6aa8 65%, #9fc3e6)",
  tint: [255, 255, 255],
  create(w, h) {
    const flakes = many(crowd(w, h, 1000, 260), () => ({ x: between(0, w), y: between(0, h), z: between(0.3, 1), phase: between(0, TAU) }));
    return (ctx, t, dt) => {
      for (const f of flakes) {
        f.y += dt * (14 + 44 * f.z);
        f.x += dt * (6 + Math.sin(t * 0.7 + f.phase) * 16) * f.z;
        if (f.y > h + 5) Object.assign(f, { x: between(-20, w), y: -5 });
        if (f.x > w + 5) f.x = -5;
        ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.6 * f.z})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 0.8 + 2.3 * f.z ** 2, 0, TAU);
        ctx.fill();
      }
    };
  },
};

export const SCENES = { rain, embers, feathers, speed, stars, lantern, bubbles, snow } satisfies Record<string, SceneSpec>;
export type SceneName = keyof typeof SCENES;
export const isScene = (name: string | undefined): name is SceneName => name !== undefined && Object.hasOwn(SCENES, name);

/** "#1fae5a" as numbers, or null for no colour of their own. */
export function toRgb(hex: string | null): Rgb | null {
  return hex ? ([1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as Rgb) : null;
}
