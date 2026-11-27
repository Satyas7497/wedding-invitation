// Generates music.wav: tanpura drone + veena-style melody in raga Mohanam + temple bells.
// Original synthesized audio (no copyrighted material).
// Usage: node music.js [seconds] [melodyStartSeconds] [bellsJSON e.g. [[880,2.4],[1174.7,2.9]]]
const fs = require('fs');
const SR = 44100, DUR = +(process.argv[2] || 42), N = Math.ceil(SR * DUR);
const L = new Float32Array(N), R = new Float32Array(N);

let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// Karplus–Strong plucked string
function pluck(freq, t0, dur, vol, pan = 0, bright = .5) {
  const start = Math.floor(t0 * SR), len = Math.floor(dur * SR);
  const p = Math.max(2, Math.round(SR / freq)), buf = new Float32Array(p);
  for (let i = 0; i < p; i++) buf[i] = rnd() * 2 - 1;
  // soften the initial noise for a rounder tone
  for (let k = 0; k < 2; k++) for (let i = 1; i < p; i++) buf[i] = buf[i] * bright + buf[i - 1] * (1 - bright);
  let idx = 0; const decay = Math.pow(0.001, 1 / (dur * freq)); // ~-60 dB over dur
  const gl = vol * (1 - pan) * .5 + vol * .5 * (pan < 0 ? 1 : 1 - pan), gr = vol * (1 + pan) * .5 + vol * .5 * (pan > 0 ? 1 : 1 + pan);
  for (let i = 0; i < len && start + i < N; i++) {
    const a = buf[idx], b = buf[(idx + 1) % p];
    const v = (a + b) * .5 * decay; buf[idx] = v; idx = (idx + 1) % p;
    const env = Math.min(1, i / (SR * .004));
    L[start + i] += a * env * gl; R[start + i] += a * env * gr;
  }
}
// temple bell: inharmonic sine partials
function bell(freq, t0, vol) {
  const parts = [[1, 1, 4], [2.76, .5, 2.5], [5.4, .3, 1.6], [8.9, .15, 1]];
  const start = Math.floor(t0 * SR);
  for (const [m, a, d] of parts) for (let i = 0; i < SR * d * 1.5 && start + i < N; i++) {
    const t = i / SR, v = Math.sin(2 * Math.PI * freq * m * t) * a * vol * Math.exp(-t * 3 / d) * Math.min(1, i / 60);
    L[start + i] += v; R[start + i] += v * .9;
  }
}

const SA = 146.83; // D
const RAT = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];
const deg = d => SA * 2 * RAT[((d % 5) + 5) % 5] * Math.pow(2, Math.floor(d / 5));

// tanpura: Pa – Sa' – Sa' – Sa, repeating
const drone = [SA * .75, SA, SA, SA * .5];
for (let t = .2, i = 0; t < DUR; t += 1.25, i++) pluck(drone[i % 4], t, 5.5, .22, (i % 2 ? .3 : -.3), .35);

// melody phrases (degree, beats) in Mohanam
const PH = [
  [[0, 1], [1, 1], [2, 1], [3, 1], [4, 2], [3, 1], [2, 1], [3, 4]],
  [[5, 1], [4, 1], [3, 1], [2, 1], [3, 1], [2, 1], [1, 1], [0, 1], [1, 2], [2, 2]],
  [[2, 1], [3, 1], [4, 1], [5, 1], [6, 2], [5, 1], [4, 1], [5, 4]],
  [[4, 1], [5, .5], [4, .5], [3, 1], [2, 1], [1, 1], [2, 1], [0, 4]],
  [[3, 2], [4, 1], [3, 1], [2, 2], [1, 1], [2, 1], [3, 4]],
  [[7, 1], [6, 1], [5, 2], [4, 1], [3, 1], [4, 2], [5, 4]],
  [[2, .5], [3, .5], [4, 1], [3, .5], [2, .5], [1, 1], [2, 2], [0, 1], [1, 1], [2, 4]],
];
const ORDER = [0, 1, 2, 3, 4, 5, 6, 2, 3, 0, 1, 4, 3];
const BEAT = 60 / 72;
let t = +(process.argv[3] || 3.3), o = 0; // when the melody starts
while (t < DUR - 3) {
  for (const [d, b] of PH[ORDER[o++ % ORDER.length]]) {
    if (t >= DUR - 3) break;
    pluck(deg(d), t, Math.min(3.4, b * BEAT * 1.8 + 1), .42, (rnd() - .5) * .4, .55);
    if (b >= 2) pluck(deg(d) * 2, t + .02, 1.6, .07, .2, .6); // shimmer
    t += b * BEAT;
  }
  t += BEAT * 2; // breath between phrases
}
pluck(deg(0), DUR - 3.2, 3.2, .45, 0, .55); // final Sa

// temple bells at the given moments
const BELLS = process.argv[4] ? JSON.parse(process.argv[4]) : [[880, 2.4], [1174.7, 2.9], [880, DUR - 4.2]];
for (const [f, at] of BELLS) bell(f, at, f > 1000 ? .06 : .08);

// simple stereo reverb (Schroeder combs + allpass)
function reverb(x, delays, fb, mix) {
  const out = new Float32Array(N);
  for (const d of delays) { const D = Math.floor(d * SR), b = new Float32Array(D); let j = 0;
    for (let i = 0; i < N; i++) { const y = b[j]; b[j] = x[i] + y * fb; j = (j + 1) % D; out[i] += y / delays.length; } }
  const D = Math.floor(.005 * SR), b = new Float32Array(D); let j = 0;
  for (let i = 0; i < N; i++) { const y = b[j]; const v = out[i] + y * -.5; b[j] = v; out[i] = y + v * .5; j = (j + 1) % D; }
  for (let i = 0; i < N; i++) x[i] = x[i] * (1 - mix) + out[i] * mix * 1.6;
}
reverb(L, [.0297, .0371, .0411, .0437], .8, .32);
reverb(R, [.0311, .0353, .0423, .0451], .8, .32);

// fades + normalize
let peak = 0;
for (let i = 0; i < N; i++) {
  const s = i / SR, f = Math.min(1, s / 1.2, (DUR - s) / 3);
  L[i] *= f; R[i] *= f; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const g = .89 / peak;
const out = Buffer.alloc(44 + N * 4);
out.write('RIFF', 0); out.writeUInt32LE(36 + N * 4, 4); out.write('WAVEfmt ', 8);
out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22); out.writeUInt32LE(SR, 24);
out.writeUInt32LE(SR * 4, 28); out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { out.writeInt16LE(Math.round(L[i] * g * 32767), 44 + i * 4); out.writeInt16LE(Math.round(R[i] * g * 32767), 46 + i * 4); }
fs.writeFileSync(__dirname + '/music.wav', out);
console.log('music.wav written,', DUR, 's');
