// Renders the extension's move sounds from scratch: original synthesis, no
// samples, no third-party recordings. Deterministic: a seeded noise source and
// plain arithmetic, so `node scripts/sounds.mjs` reproduces public/sounds/*.wav.
//   node scripts/sounds.mjs          write the files and print their stats
//   node scripts/sounds.mjs --check  only print the stats
import { writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const RATE = 22050
const TAU = Math.PI * 2

/** Mulberry32: a tiny seeded PRNG, so the noise is identical on every run. */
function random(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** RBJ cookbook biquad, applied in place. */
function biquad(buffer, type, frequency, q) {
  const w = (TAU * frequency) / RATE
  const cos = Math.cos(w)
  const alpha = Math.sin(w) / (2 * q)
  let b0, b1, b2
  if (type === 'lowpass') [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2]
  else if (type === 'highpass') [b0, b1, b2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2]
  else [b0, b1, b2] = [alpha, 0, -alpha] // band-pass, 0 dB peak
  const a0 = 1 + alpha,
    a1 = -2 * cos,
    a2 = 1 - alpha
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0
  for (let i = 0; i < buffer.length; i++) {
    const x = buffer[i]
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0
    x2 = x1
    x1 = x
    y2 = y1
    y1 = y
    buffer[i] = y
  }
  return buffer
}

class Track {
  constructor(seconds, seed) {
    this.data = new Float64Array(Math.round(seconds * RATE))
    this.noise = random(seed)
  }
  /** A decaying resonance. `glide` bends the pitch down from above during the strike. */
  mode(at, frequency, decay, amp, { attack = 0.0004, glide = 0 } = {}) {
    const start = Math.round(at * RATE)
    let phase = 0
    for (let i = start; i < this.data.length; i++) {
      const t = (i - start) / RATE
      const env = Math.exp(-t / decay) * Math.min(1, t / attack)
      if (env < 1e-5 && t > attack) break
      phase += (TAU * frequency * (1 + glide * Math.exp(-t / 0.006))) / RATE
      this.data[i] += amp * env * Math.sin(phase)
    }
    return this
  }
  /** A filtered noise burst: the contact transient of wood on wood. */
  burst(at, decay, amp, frequency, q, type = 'bandpass') {
    const length = Math.min(this.data.length, Math.round((at + decay * 9) * RATE))
    const start = Math.round(at * RATE)
    const part = new Float64Array(length - start)
    for (let i = 0; i < part.length; i++) {
      const t = i / RATE
      part[i] = (this.noise() * 2 - 1) * Math.exp(-t / decay) * Math.min(1, t / 0.0003)
    }
    biquad(part, type, frequency, q)
    for (let i = 0; i < part.length; i++) this.data[start + i] += amp * part[i]
    return this
  }
  /** A bell-like note: inharmonic partials with a soft attack. */
  bell(
    at,
    frequency,
    decay,
    amp,
    partials = [
      [1, 1],
      [2.76, 0.16],
      [5.4, 0.05],
    ],
  ) {
    for (const [ratio, level] of partials)
      this.mode(at, frequency * ratio, decay / Math.sqrt(ratio), amp * level, { attack: 0.003 })
    return this
  }
  /** One soft wooden click: a short contact burst plus the body's resonances. */
  click(at, pitch = 1, amp = 1) {
    this.burst(at, 0.0012, 0.55 * amp, 3300 * pitch, 1.1)
    this.mode(at, 1180 * pitch, 0.016, 0.42 * amp, { glide: 0.04 })
    this.mode(at, 2430 * pitch, 0.008, 0.2 * amp)
    this.mode(at, 560 * pitch, 0.024, 0.3 * amp, { glide: 0.06 })
    this.mode(at, 3870 * pitch, 0.004, 0.08 * amp)
    return this
  }
  /** DC block, soften the top end, fade both ends and normalize the peak. */
  finish(peak, lowpass = 7000) {
    const d = this.data
    biquad(d, 'highpass', 40, 0.707)
    biquad(d, 'lowpass', lowpass, 0.707)
    const fade = Math.round(0.012 * RATE)
    for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fade)
    d[0] = 0
    // Remove any residual offset with a ramp that stays zero at both ends.
    const mean = d.reduce((s, v) => s + v, 0) / d.length
    const k = (mean * Math.PI) / 2
    for (let i = 0; i < d.length; i++) d[i] -= k * Math.sin((Math.PI * i) / (d.length - 1))
    const max = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
    return Float64Array.from(d, (v) => (v * peak) / max)
  }
}

/** Each event and its recipe. Peaks are set by ear-for-numbers: the frequent
 * move click is softest, capture and the game end are the strongest. */
export const SOUNDS = {
  move: () => new Track(0.11, 1).click(0).finish(0.55),
  capture: () =>
    new Track(0.17, 2)
      .burst(0, 0.003, 0.7, 2100, 0.8)
      .click(0, 0.72, 1)
      .click(0.016, 0.9, 0.75)
      .mode(0, 210, 0.04, 0.45, { glide: 0.1 })
      .finish(0.8, 6500),
  castle: () => new Track(0.23, 3).click(0, 1.02, 1).click(0.1, 0.9, 0.9).finish(0.58),
  check: () =>
    new Track(0.4, 4)
      .click(0, 1, 0.5)
      .bell(0.012, 1175, 0.06, 0.5)
      .bell(0.1, 1568, 0.085, 0.55)
      .finish(0.62, 8000),
  promote: () =>
    new Track(0.6, 5)
      .click(0, 1, 0.45)
      .bell(0.02, 1047, 0.1, 0.42)
      .bell(0.09, 1319, 0.1, 0.42)
      .bell(0.16, 1568, 0.12, 0.46)
      .bell(0.23, 2093, 0.14, 0.36)
      .finish(0.62, 8000),
  end: () => {
    // A soft, strummed C major chord with a marimba-like timbre.
    const marimba = [
      [1, 1],
      [3.93, 0.08],
      [9.2, 0.015],
    ]
    return new Track(0.86, 6)
      .click(0, 0.85, 0.35)
      .bell(0.01, 262, 0.22, 0.42, marimba)
      .bell(0.03, 523, 0.2, 0.5, marimba)
      .bell(0.055, 659, 0.18, 0.42, marimba)
      .bell(0.08, 784, 0.18, 0.4, marimba)
      .finish(0.72, 6000)
  },
  illegal: () =>
    new Track(0.13, 7)
      .burst(0, 0.006, 0.6, 520, 0.707, 'lowpass')
      .mode(0, 150, 0.032, 0.8, { glide: 0.35, attack: 0.001 })
      .mode(0, 330, 0.014, 0.2)
      .finish(0.5, 2200),
}

export function pcm(samples) {
  return Int16Array.from(samples, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767))
}

/** A 16-bit mono PCM WAV file. Chrome's decodeAudioData reads it natively. */
export function wav(samples) {
  const data = pcm(samples)
  const out = Buffer.alloc(44 + data.length * 2)
  out.write('RIFF', 0)
  out.writeUInt32LE(36 + data.length * 2, 4)
  out.write('WAVEfmt ', 8)
  out.writeUInt32LE(16, 16)
  out.writeUInt16LE(1, 20)
  out.writeUInt16LE(1, 22)
  out.writeUInt32LE(RATE, 24)
  out.writeUInt32LE(RATE * 2, 28)
  out.writeUInt16LE(2, 32)
  out.writeUInt16LE(16, 34)
  out.write('data', 36)
  out.writeUInt32LE(data.length * 2, 40)
  data.forEach((v, i) => out.writeInt16LE(v, 44 + i * 2))
  return out
}

export function stats(samples) {
  let peak = 0,
    sum = 0,
    energy = 0,
    crossings = 0
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i]
    peak = Math.max(peak, Math.abs(v))
    sum += v
    energy += v * v
    if (i && Math.sign(v) !== Math.sign(samples[i - 1])) crossings++
  }
  return {
    ms: Math.round((samples.length / RATE) * 1000),
    peakDb: 20 * Math.log10(peak),
    rmsDb: 10 * Math.log10(energy / samples.length),
    dc: sum / samples.length,
    first: samples[0],
    last: samples[samples.length - 1],
    // A rough brightness measure: zero crossings per second / 2 ≈ dominant Hz.
    brightness: Math.round((crossings * RATE) / samples.length / 2),
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes('--check')
  if (!check) mkdirSync('public/sounds', { recursive: true })
  let total = 0
  for (const [name, render] of Object.entries(SOUNDS)) {
    const samples = render()
    const file = wav(samples)
    total += file.length
    if (!check) writeFileSync('public/sounds/' + name + '.wav', file)
    const s = stats(samples)
    console.log(
      name.padEnd(8),
      String(s.ms).padStart(4) + ' ms',
      'peak ' + s.peakDb.toFixed(1) + ' dBFS',
      'rms ' + s.rmsDb.toFixed(1) + ' dBFS',
      'dc ' + s.dc.toExponential(1),
      'ends ' + s.first.toFixed(4) + '/' + s.last.toFixed(4),
      '~' + s.brightness + ' Hz',
      (file.length / 1024).toFixed(1) + ' KB',
    )
  }
  console.log('total', (total / 1024).toFixed(1) + ' KB')
}
