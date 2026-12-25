"""Synthesises the four ambient tracks in public/audio. Needs numpy and ffmpeg.

    python3 scripts/make-audio.py

Everything is generated from oscillators and noise, so the tracks carry no licence.
"""
import subprocess, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np

SR = 44100
OUT = Path(__file__).resolve().parent.parent / "public" / "audio"
hz = lambda midi: 440.0 * 2 ** ((midi - 69) / 12)


def lowpass(x, cutoff):
    """FFT low-pass with a gentle slope."""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(np.fft.rfft(x) / np.sqrt(1 + (f / cutoff) ** 6), len(x))


def reverb(x, seconds, seed, damp=3500):
    rng = np.random.default_rng(seed)
    n = int(seconds * SR)
    ir = lowpass(rng.standard_normal(n), damp) * np.exp(-np.linspace(0, 7, n))
    ir /= np.sqrt((ir**2).sum())
    size = len(x) + n
    wet = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)
    wet[:n] += wet[len(x):len(x) + n]  # wrap the tail so the loop has no seam
    return wet[: len(x)]


def add(buf, start, note):
    """Mixes a note in, wrapping past the end so the loop stays continuous."""
    i = (int(start * SR) + np.arange(len(note))) % len(buf)
    np.add.at(buf, i, note)


def pad(freq, seconds, partials=6, detune=0.003, bright=1.0):
    t = np.arange(int(seconds * SR)) / SR
    x = sum(np.sin(2 * np.pi * freq * k * d * t + k * d * 9) * bright ** (k - 1) / k**1.5 for k in range(1, partials + 1) for d in (1 - detune, 1, 1 + detune))
    return x * np.sin(np.pi * np.linspace(0, 1, len(t))) ** 0.7


def pluck(freq, seconds, tone=5.0):
    t = np.arange(int(seconds * SR)) / SR
    x = sum(np.sin(2 * np.pi * freq * k * t) * np.exp(-t * (1.1 + 0.9 * k)) / k**1.2 for k in range(1, int(tone) + 1))
    return x * np.minimum(1, t * 300)


def master(left, right, name):
    x = np.stack([left, right], 1)
    x -= x.mean(0)
    x = np.tanh(x / np.abs(x).max() * 1.15) * 0.62
    pcm = (x * 32767).astype("<i2").tobytes()
    OUT.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(SR), "-ac", "2", "-i", "-", "-b:a", "112k", str(OUT / f"{name}.mp3")], input=pcm, check=True)


def chords(length, progression, octave_gain=(1, 0.5), **kw):
    buf = np.zeros(int(length * SR))
    step = length / len(progression)
    for i, chord in enumerate(progression):
        for j, m in enumerate(chord):
            add(buf, i * step - step * 0.3, pad(hz(m), step * 1.6, **kw) * (0.9 if j else 1.2))
    return buf


def gotham():
    n, rng = 80, np.random.default_rng(27)
    drone = lowpass(chords(n, [(38, 45, 53), (34, 41, 50), (36, 43, 51), (33, 40, 49)], partials=5, bright=0.7), 700)
    rain = rng.standard_normal((2, n * SR))
    rain = np.stack([lowpass(r, 5200) - lowpass(r, 700) for r in rain])
    rain *= (0.8 + 0.2 * np.sin(2 * np.pi * np.arange(n * SR) / (n * SR) * 5)) / np.abs(rain).max()
    bells = np.zeros(n * SR)
    for i in range(20):
        add(bells, i * 4 + rng.uniform(0, 1.5), pluck(hz(rng.choice([62, 65, 69, 72, 74, 77])), 4) * rng.uniform(0.3, 0.8))
    wet = reverb(bells, 4, 1)
    drone /= np.abs(drone).max(); wet /= np.abs(wet).max()
    master(drone * 0.7 + wet * 0.35 + rain[0] * 0.55, drone * 0.7 + np.roll(wet, 700) * 0.35 + rain[1] * 0.55, "gotham-rain")


def watchtower():
    n = 80
    a = chords(n, [(48, 55, 64, 71, 74), (45, 52, 60, 67, 71), (41, 53, 60, 64, 72), (43, 50, 59, 66, 69)], partials=7, bright=0.85)
    b = chords(n, [(60, 67, 76), (57, 64, 72), (53, 65, 69), (55, 62, 71)], partials=4, detune=0.006)
    t = np.arange(n * SR) / (n * SR)
    a = lowpass(a, 1500) * (0.8 + 0.2 * np.sin(2 * np.pi * 10 * t)); b = reverb(lowpass(b, 2600), 5, 3)
    a /= np.abs(a).max(); b /= np.abs(b).max()
    pan = 0.5 + 0.35 * np.sin(2 * np.pi * 4 * t)
    master(a * 0.8 + b * pan * 0.7, a * 0.8 + b * (1 - pan) * 0.7, "watchtower-orbit")


def central():
    beat = 60 / 112
    bars = 36
    n = bars * 4 * beat
    size = int(n * SR)
    arp, bass = np.zeros(size), np.zeros(size)
    prog = [(57, 60, 64, 69), (53, 57, 60, 65), (48, 55, 60, 64), (55, 59, 62, 67)]
    for bar in range(bars):
        chord = prog[(bar // 2) % 4]
        for s in range(16):
            m = chord[(s * 3) % 4] + (12 if s % 8 in (3, 6) else 0)
            add(arp, (bar * 4 + s / 4) * beat, pluck(hz(m), 0.5, 7) * (0.9 if s % 4 == 0 else 0.55))
        for q in range(8):
            t = np.arange(int(beat * 0.45 * SR)) / SR
            add(bass, (bar * 4 + q / 2) * beat, np.sin(2 * np.pi * hz(chord[0] - 24) * t) * np.exp(-t * 6) * np.minimum(1, t * 200))
    pads = lowpass(chords(size / SR, [prog[(i % 4)] for i in range(18)], partials=5), 1200)
    pads = np.resize(pads, size)
    echo = arp + 0.45 * np.roll(arp, int(beat * 0.75 * SR)) + 0.2 * np.roll(arp, int(beat * 1.5 * SR))
    wet = reverb(echo, 2, 5)
    for x in (arp, bass, pads, wet): x /= np.abs(x).max()
    side = 0.25 * np.roll(arp, int(beat * 0.75 * SR))
    master(bass * 0.6 + pads * 0.4 + arp * 0.4 + side + wet * 0.3, bass * 0.6 + pads * 0.4 + arp * 0.4 - side + wet * 0.3, "central-city-run")


def themyscira():
    n, rng = 84, np.random.default_rng(1941)
    scale = [62, 64, 66, 69, 71, 74, 76, 78, 81]
    harp = np.zeros(n * SR)
    pos, t = 4, 0.0
    while t < n - 0.5:
        pos = int(np.clip(pos + rng.integers(-2, 3), 0, len(scale) - 1))
        add(harp, t, pluck(hz(scale[pos]), 3.2, 6) * rng.uniform(0.4, 1))
        if rng.random() < 0.25: add(harp, t + 0.04, pluck(hz(scale[max(0, pos - 3)] - 12), 3.5, 5) * 0.6)
        t += rng.choice([0.5, 0.5, 1.0, 1.0, 1.5])
    air = chords(n, [(50, 57, 66), (47, 54, 62), (43, 55, 59), (45, 57, 61)], partials=4, detune=0.004)
    wet = reverb(harp, 3.5, 7, 5000); air = lowpass(air, 1100)
    for x in (harp, wet, air): x /= np.abs(x).max()
    master(air * 0.5 + harp * 0.45 + wet * 0.35, air * 0.5 + harp * 0.38 + np.roll(wet, 900) * 0.42, "themyscira-dawn")


if __name__ == "__main__":
    with ProcessPoolExecutor(4) as pool:
        for job in [pool.submit(f) for f in (gotham, watchtower, central, themyscira)]:
            job.result()
    print("Wrote", *sorted(p.name for p in OUT.glob("*.mp3")), file=sys.stderr)
