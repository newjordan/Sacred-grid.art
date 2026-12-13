// Twelve bars at 144 BPM. One quarter note = 20,000 samples exactly.
const rate = 48000, beat = 20000, length = 48 * beat;
const { sin, cos, PI, exp, tanh, min, max } = Math;
const tau = 2 * PI;
const hz = midi => 440 * 2 ** ((midi - 69) / 12);
const track = () => new Float32Array(length);
const left = track(), right = track(), drums = track(), bass = track(), wobble = track();
const duck = track().fill(1);
const hits = [];
let seed = 181;
const noise = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 2147483648 - 1;

function note(start, duration, play) {
  const from = Math.round(start * beat), n = Math.round(duration * beat);
  for (let j = 0; j < n && from + j < length; j++) {
    play(from + j, j / rate, j / n, min(1, j / 96, (n - j) / 480));
  }
}
function kick(b) {
  hits.push(b);
  note(b, 0.92, (i, t, u, env) => {
    const phase = tau * (47 * t + 3.8 * (1 - exp(-55 * t)));
    drums[i] += env * (1.18 * tanh(1.9 * sin(phase)) * exp(-10 * t) + 0.44 * noise() * exp(-340 * t));
    duck[i] = 1 - 0.96 * exp(-16 * t);
  });
}
function snare(b, gain = 1) {
  let low = 0;
  note(b, 1.1, (i, t, u, env) => {
    const r = noise();
    low += 0.44 * (r - low);
    const shell = sin(tau * (186 * t + 1.2 * (1 - exp(-80 * t))));
    const clap = t < 0.036 ? 0.6 + 0.4 * cos(tau * 84 * t) : 0.58;
    drums[i] += gain * env * (shell * exp(-22 * t) + (low + r * 0.45) * clap * 1.32 * exp(-10 * t));
  });
}
function hat(b, gain, open) {
  let last = 0;
  note(b, 0.48, (i, t, u, env) => {
    const r = noise();
    const hat = (r - last) * env * gain * exp(-(open ? 23 : 80) * t);
    last = r;
    left[i] += hat;
    right[i] += hat * (open ? 0.6 : 1.23);
  });
}
// FM bass with a stable fundamental. The same articulation curve opens the
// filter, increases the modulation index and pushes the camera in the film.
function growl(start, duration, pitch, cycles, color) {
  const f = hz(pitch);
  let low = 0, phase = 0;
  note(start, duration, (i, t, u, env) => {
    const wave = (0.5 - 0.5 * cos(tau * (cycles * u + 0.07))) ** 1.35;
    phase += tau * f / rate * (1 + 0.28 * exp(-55 * t) - 0.13 * u ** 9);
    const mod = sin(phase * color + 0.52 * sin(phase * 4));
    const bite = sin(phase * 2 + (0.4 + 4.8 * wave) * mod) + 0.46 * sin(phase * 3.012);
    low += (0.029 + 0.36 * wave * wave) * (tanh(2.4 * bite) - low);
    bass[i] += env * ((0.33 + 0.22 * wave) * sin(phase) + (0.08 + 0.37 * wave) * low);
    wobble[i] = wave * env;
  });
}
function bell(b, midi, pan, volume) {
  const f = hz(midi);
  note(b, 5, (i, t, u, env) => {
    const p = tau * f * t;
    const chime = volume * env * exp(-3.2 * t) * sin(p + 1.6 * exp(-12 * t) * sin(2.005 * p));
    left[i] += chime * (1 - pan);
    right[i] += chime * (1 + pan);
  });
}
const chords = [[53,60,68,72],[49,56,65,72],[51,58,67,74],[48,55,63,70]];
for (let bar = 0; bar < 12; bar++) {
  const b = bar * 4, drop = bar >= 2 && bar < 10;
  const chord = chords[[0,3,0,1,2,3,0,1,2,3,0,0][bar]];
  for (const midi of chord) {
    note(b, 5.4, (i, t, u, env) => {
      const p = tau * hz(midi) * t;
      const a = (drop ? 0.018 : 0.049) * sin(PI * u) ** 0.7;
      left[i] += a * sin(p * 0.997 + 0.3 * sin(p));
      right[i] += a * sin(p * 1.003 + 0.3 * sin(p));
    });
  }
  bell(b, chord[3], -0.19, drop ? 0.107 : 0.23);
  bell(b + 1.5, chord[2], 0.26, 0.14);
  if (bar % 2 === 0) bell(b + 2.75, chord[1] + 12, 0, 0.14);
  if (bar !== 11) kick(b);
  if (bar < 10) snare(b + 2, drop ? 1 : 0.65);
  if (drop) {
    kick(b + (bar % 2 ? 3.25 : 1.5));
    if (bar % 2 === 0) kick(b + 2.75);
    const root = chord[0] - 24;
    const triplet = bar >= 6;
    growl(b, 1.48, root, triplet ? 3 : 2, triplet ? 3 : 1);
    growl(b + 1.5, 0.48, root + 12, 1, 2);
    growl(b + 2.25, 0.96, root + (bar % 2 ? 7 : 0), triplet ? 2 : 1, 1);
    if (bar !== 9) growl(b + 3.25, 0.72, root + (bar % 2 ? 12 : 3), bar % 2 ? 2 : 1, 3);
  } else {
    note(b, 3.94, (i, t, u, env) => {
      bass[i] += env * 0.35 * sin(tau * hz(chord[0] - 24) * t) * (1 - u ** 2);
    });
  }
  if (bar < 10) for (let j = 0; j < 8; j++) hat(b + j / 2, j % 2 ? 0.13 : 0.056, j === 3);
  if (bar === 1 || bar === 5 || bar === 9) {
    for (let j = 0; j < 5; j++) snare(b + 3 + j * 0.18, 0.14 + j * 0.086);
    let hiss = 0;
    note(b + 2, 2, (i, t, u, env) => {
      hiss += (0.01 + u ** 4 * 0.6) * (noise() - hiss);
      drums[i] += env * 0.26 * hiss * u;
    });
  }
}
const pcm = new Float32Array(2 * length);
for (let i = 0; i < length; i++) {
  if (i >= 15000) {
    left[i] += 0.37 * right[i - 15000];
    right[i] += 0.35 * left[i - 15000];
  }
  const center = drums[i] + duck[i] * bass[i];
  const fade = min(1, (length - i) / 14500);
  pcm[2*i] = fade * 0.5 * tanh(1.26 * (center + left[i] * duck[i]));
  pcm[2*i+1] = fade * 0.5 * tanh(1.26 * (center + right[i] * duck[i]));
}
module.exports = { pcm, rate, hits, wobble };
