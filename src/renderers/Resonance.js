import { harmonicRose } from './HarmonicRose';
import { ShapeType } from '../constants/ShapeTypes';
import {
  aggregateOrbitEnergy, extractAddressEnergy, TOTAL_ADDRESSES, ORBIT_COUNT, DECAGON_ORDER,
} from '../audioVisualizer/F181HarmonicAddressing';

const TAU = Math.PI * 2;
const PHI = (1 + Math.sqrt(5)) / 2;
const gold = '#ffcb76';
const frost = '#adfff2';
const clamp = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x));

// All time constants are in seconds. Integrate velocity rather than multiplying
// elapsed time by a changing audio level (which would make the flower jump).
export class ResonanceMotion {
  clock = 0;
  bass = 0;
  voice = 0;
  air = 0;
  pulse = 0;
  addresses = new Float32Array(TOTAL_ADDRESSES);
  energy = new Float32Array(ORBIT_COUNT);
  orbits = new Float32Array(ORBIT_COUNT);
  spectrum = new Float32Array(30);
  ripple = 1;

  step(dt, data, gain, sampleRate) {
    const bands = data?.energyBands;
    const follow = (value, target, attack, release) =>
      value + (target - value) * (1 - Math.exp(-dt / (target > value ? attack : release)));
    this.bass = follow(this.bass, clamp((bands?.bass || 0) * gain * 0.42), 0.045, 0.23);
    this.voice = follow(this.voice, clamp((bands?.mid || 0) * gain * 0.65), 0.12, 0.42);
    this.air = follow(this.air, clamp((bands?.treble || 0) * gain), 0.035, 0.18);
    this.pulse = data?.isBeat ? clamp(gain) : this.pulse * Math.exp(-dt / 0.23);
    this.ripple = data?.isBeat && gain > 0 ? 0 : Math.min(1, this.ripple + dt * 1.3);
    this.clock += dt * (1 + this.voice * 1.8 + this.pulse * 1.2);

    // The dial is a log-frequency spectrum, repeated once per petal.
    for (let i = 0; i < this.spectrum.length; i++) {
      let level = 0;
      if (data) {
        const bins = data.frequencyData;
        const bin = Math.round(45 * 2 ** (i * 8 / this.spectrum.length) / sampleRate * 2 * bins.length);
        level = clamp(((bins[bin] || 0) / 255) ** 2 * gain);
      }
      this.spectrum[i] = follow(this.spectrum[i], level, 0.036, 0.16);
    }

    // Assign the 18 F181 orbits to successive mirrored filaments. Normalize
    // against the dominant orbit, not total FFT power, and gate silence.
    let peak = 1;
    if (data) {
      extractAddressEnergy(data.frequencyData, sampleRate, data.frequencyData.length * 2, this.addresses);
      aggregateOrbitEnergy(this.addresses, this.energy);
      for (const e of this.energy) peak = Math.max(peak, e);
    }
    for (let i = 0; i < ORBIT_COUNT; i++) {
      const target = data ? clamp(this.energy[i] / peak * gain) : 0;
      this.orbits[i] = follow(this.orbits[i], target, 0.08, 0.35);
    }
  }
}

function surface(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return canvas.getContext('2d');
}

function halo(c, x, y, size, color, strength) {
  const light = c.createRadialGradient(x, y, 0, x, y, size);
  light.addColorStop(0, color);
  light.addColorStop(1, 'transparent');
  c.globalAlpha = strength;
  c.fillStyle = light;
  c.fillRect(x - size, y - size, size * 2, size * 2);
}

function stroke(c, color, alpha, width = 1) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.globalAlpha = alpha;
  c.stroke();
}

function ring(c, radius, color, alpha, width, x = 0, y = 0) {
  c.beginPath();
  c.arc(x, y, radius, 0, TAU);
  stroke(c, color, alpha, width);
}

function jewel(c, x, y, size, color) {
  halo(c, x, y, size * 10, color, 0.19);
  halo(c, x, y, size * 4, color, 0.35);
  halo(c, x, y, size * 2, color, 0.65);
  c.globalAlpha = 1;
  c.fillStyle = '#fff9df';
  c.beginPath();
  c.moveTo(x - size * 2.8, y);
  c.quadraticCurveTo(x, y - size * 0.15, x, y - size * 1.8);
  c.quadraticCurveTo(x, y - size * 0.15, x + size * 2.8, y);
  c.quadraticCurveTo(x, y + size * 0.15, x, y + size * 1.8);
  c.quadraticCurveTo(x, y + size * 0.15, x - size * 2.8, y);
  c.fill();
}

// Only the initial polar coordinates are reused. No star pixels or background
// texture: the field is projected and lit anew for every frame.
function starSeeds(radius) {
  const count = Math.min(2400, Math.round(radius * 2.5));
  return Array.from({ length: count }, (_, index) => {
    const i = index + 1;
    const angle = TAU * i / PHI;
    const r = Math.sqrt(i / count) * radius;
    return {
      x: r * Math.cos(angle), y: r * Math.sin(angle),
      phase: i * PHI, depth: 0.3 + 0.7 * Math.cos(i) ** 6,
      size: 0.76 + 1.25 * Math.cos(i) ** 12,
    };
  });
}

// Draw into a live, resolution-limited layer. Differential rotation and
// travelling radial waves continue even when there is no audio input.
export function drawFirmament(c, width, height, stars, motion, warm) {
  const { clock: t, bass, voice, air, pulse, orbits } = motion;
  c.save();
  c.scale(c.canvas.width / width, c.canvas.height / height);
  c.translate(width / 2, height / 2);
  const radius = Math.hypot(width, height) / 2;
  const sky = c.createRadialGradient(0, 0, 0, 0, 0, radius * (1.02 + 0.05 * Math.sin(t * 0.28) + 0.05 * bass));
  sky.addColorStop(0, warm ? '#361a38' : '#032e41');
  sky.addColorStop(0.34 + pulse * 0.04, '#091532');
  sky.addColorStop(1, '#020510');
  c.globalAlpha = 1;
  c.fillStyle = sky;
  c.fillRect(-width / 2, -height / 2, width, height);
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < stars.length; i++) {
    const star = stars[i];
    const energy = orbits[i % ORBIT_COUNT];
    const wave = Math.sin(star.phase + t * (0.6 + star.depth));
    const spin = t * (0.004 + 0.013 * star.depth) + 0.008 * wave;
    const scale = 1 + star.depth * (0.014 * wave + 0.022 * bass + 0.01 * energy);
    const sin = Math.sin(spin) * scale, cos = Math.cos(spin) * scale;
    const x = star.x * cos - star.y * sin, y = star.x * sin + star.y * cos;
    if (Math.abs(x) > width / 2 + 30 || Math.abs(y) > height / 2 + 30) continue;
    const light = (wave + 1) * 0.5;
    const size = star.size * (0.86 + 0.33 * light + 0.24 * air);
    c.fillStyle = i % 5 ? '#92dcff' : gold;
    c.globalAlpha = 0.12 + 0.43 * light ** 2 + 0.24 * energy + 0.14 * air;
    c.fillRect(x, y, size, size);
    if (i % 71 === 0) halo(c, x, y, 4 + light * 3, '#3defff', 0.24 + 0.29 * light);
    if (i % 139 === 0) jewel(c, x, y, 1 + light + energy, i % 2 ? frost : gold);
  }

  // Three adjacent threads per F181 orbit. Opposite banks share the same
  // travelling phase so the aurora folds about the centre without jitter.
  c.save();
  c.scale(width / 1600, height / 1000);
  const drift = Math.sin(t * 0.32) * 72;
  const swell = 1 + 0.15 * Math.sin(t * 0.5) + voice * 0.26;
  const threads = 3 * ORBIT_COUNT;
  for (const color of warm ? ['#a354e8', '#d75971'] : ['#248dea', '#8548ed']) {
    for (let i = 0; i < threads; i++) {
      const f = i / (threads - 1);
      const energy = orbits[Math.floor(i / 3)];
      const phase = f * TAU * PHI - t * 0.62;
      const crest = Math.cos(phase);
      const y = 226 * Math.sin(f * Math.PI / PHI) - 90;
      c.beginPath();
      c.moveTo(-805, y + 68 * Math.cos(f * TAU + t * 0.45) + drift);
      c.bezierCurveTo(-566 + drift, (382 - 710 * f) * swell + 72 * crest,
        -449 - 44 * bass, -451 + 390 * f - drift + 64 * energy,
        -180, -95 + 50 * Math.sin(t * 0.41));
      stroke(c, color, 0.026 + 0.08 * crest ** 10 + 0.04 * energy, 1.35 + air * 0.65);
    }
    halo(c, -550 + drift, -60 - drift, 344 * swell, color, 0.16 + 0.08 * voice);
    c.rotate(Math.PI);
  }
  c.restore();

  c.restore();
}

// Construct both sides of a petal in the same local frame. The two handles
// counter-rotate through one another, weaving a moving guilloché pattern.
function veil(c, n, phase, reach, spread, curl, motion, colors, weight) {
  c.save();
  c.rotate(phase);
  const ink = c.createRadialGradient(0, 0, 0, 0, 0, reach);
  colors.forEach((color, i) => ink.addColorStop(i / (colors.length - 1), color));
  for (let i = 0; i < ORBIT_COUNT; i++) {
    const f = i / (ORBIT_COUNT - 1);
    const resonance = motion.orbits[i];
    const length = reach * (1 - 0.29 * f + 0.075 * resonance);
    const waist = spread * (0.58 + 0.6 * f + resonance * 0.1);
    const turn = curl * (f - 0.4);
    c.beginPath();
    for (let j = 0; j < n; j++) {
      c.moveTo(0, 0);
      c.bezierCurveTo(length * 0.25, waist + turn, length * 0.82, waist * (0.85 - f) + turn, length, 0);
      c.bezierCurveTo(length * 0.82, -waist * (0.85 - f) + turn, length * 0.25, -waist + turn, 0, 0);
      c.rotate(TAU / n);
    }
    stroke(c, ink, weight * (i === 0 ? 0.95 : 0.2 + 0.24 * resonance), i === 0 ? 1.4 : 0.84);
  }
  c.restore();
}

function astrolabe(c, n, angle, radius, strength, spectrum) {
  c.save();
  c.rotate(angle);
  ring(c, radius, gold, strength * 0.8, 0.85);
  ring(c, radius + 7, frost, strength * 0.42, 0.7);
  c.beginPath();
  for (let i = 0; i < n * 30; i++) {
    c.moveTo(radius + 3, 0);
    const length = spectrum ? spectrum[i % spectrum.length] * 42 : 0;
    c.lineTo(radius + (i % 5 ? 6 : 13) + length, 0);
    c.rotate(TAU / (n * 30));
  }
  stroke(c, gold, strength, 1);
  for (let i = 0; i < n; i++) {
    c.beginPath();
    c.moveTo(radius, 0);
    c.lineTo(radius * Math.cos(2 * TAU / n), radius * Math.sin(2 * TAU / n));
    stroke(c, gold, strength * 0.65, 0.8);
    ring(c, 7, gold, strength, 0.9, radius);
    jewel(c, radius, 0, 3.3, gold);
    c.rotate(TAU / n);
  }
  c.restore();
}

export default class Resonance {
  motion = new ResonanceMotion();

  draw(renderer, settings) {
    const { width, height, ctx: c } = renderer;
    const { analyzer, gain, mode } = settings.resonance;
    const primary = settings.shapes.primary;
    const now = performance.now();
    const dt = clamp((now - (this.lastTime ?? now)) / 1000, 0, 0.1);
    this.lastTime = now;
    const data = analyzer?.updateAudioData() ? analyzer.getAudioData() : null;
    this.motion.step(dt, data, gain, analyzer?.audioContext?.sampleRate);
    const { bass, voice, air, pulse, ripple, spectrum, clock: t } = this.motion;
    const decagon = mode === 'decagon';
    const symmetry = primary.type === ShapeType.FLOWER_OF_LIFE ? 6 :
      primary.type === ShapeType.MANDALA ? primary.mandalaSymmetry : primary.vertices;
    const n = decagon ? DECAGON_ORDER : clamp(Math.round(symmetry), 3, 12);
    const angle = primary.rotation * TAU / 360 + t * 0.046 * (primary.animation.reverse ? -1 : 1);
    const framing = settings.resonance.controls ? 1 : 0;
    this.inset = framing + ((this.inset ?? framing) - framing) * Math.exp(-dt * 7);
    const lift = this.inset * Math.min(height * 0.051, width < 700 ? 48 : 40);
    const scale = Math.min(width / 1030, height / (1050 + 130 * this.inset)) * clamp(Math.sqrt(primary.size / 282), 0.65, 1.35);
    const breathe = 1 + 0.033 * Math.sin(t * 0.72) + 0.064 * bass + 0.038 * pulse;
    const grid = settings.colors.gradient.lines;
    const accent = grid.enabled && grid.colors.length ? grid.colors[grid.colors.length - 1] : settings.colors.lineColor;
    if (this.width !== width || this.height !== height) {
      this.width = width;
      this.height = height;
      this.stars = starSeeds(Math.hypot(width, height) / 2);
      const ratio = Math.min(0.5, 740 / Math.max(width, height));
      this.echo = surface(width * ratio, height * ratio);
      const skyScale = Math.min(1, 980 / Math.max(width, height));
      this.skyLayer = surface(width * skyScale, height * skyScale);
      this.bloom = surface(width * ratio / 8, height * ratio / 8);
    }

    c.save();
    c.clearRect(0, 0, width, height);
    c.translate(width / 2, height / 2 - lift);
    c.scale(scale, scale);
    c.globalCompositeOperation = 'lighter';
    // Larger circles continue the seed construction beyond the central flower.
    c.save();
    c.rotate(-angle * 0.7);
    for (let i = 0; i < n; i++) {
      const r = 356 * breathe;
      ring(c, r, accent, 0.12, 0.8, r);
      ring(c, r / PHI, '#8185ff', 0.22, 0.9, r);
      halo(c, r, 0, 192, decagon ? '#fd7738' : '#03b9c0', 0.066 + air * 0.05);
      c.rotate(TAU / n);
    }
    c.restore();
    astrolabe(c, n, -angle * 0.48, 385 + 7 * Math.cos(t * 0.52), 0.5 + air * 0.45, spectrum);
    if (ripple < 1) {
      ring(c, 110 + 310 * ripple, frost, 0.68 * (1 - ripple) ** 2 * clamp(gain), 1.5);
    }
    const bend = Math.sin(t * 0.52) * 135;
    const spread = (173 + 47 * Math.cos(t * 0.46) + voice * 57) * Math.sqrt(6 / n);
    const dusk = `hsl(${257 + Math.sin(t * 0.19) * 33 + 18 * voice}, 95%, 68%)`;
    veil(c, n, -angle + Math.PI / n, 428 * breathe, spread, -bend, this.motion,
      ['#030920', '#432491', dusk, '#60eaff'], 0.79);
    c.scale(breathe, breathe);
    harmonicRose(c, n, angle, this.motion, decagon);
    c.rotate(angle);
    for (let i = 0; i < n; i++) {
      ring(c, 158, frost, 0.55, 1.1, 158);
      ring(c, 154, accent, 0.42, 0.8, 158);
      halo(c, 306, 0, 86, decagon ? '#ff5f14' : '#00ecb0', 0.15 + voice * 0.09);
      jewel(c, 316, 0, 4.5 + air * 3, decagon ? gold : frost);
      c.rotate(TAU / n);
    }
    astrolabe(c, n, -angle * PHI, 316 / PHI, 0.92);
    const inner = clamp(primary.fractal.scale * 2, 0.7, 1.35);
    c.scale(inner, inner);
    veil(c, n, Math.PI / n, 183 + 22 * pulse, spread * 0.41, -bend * 0.36, this.motion,
      ['#241409', '#ffad4a', '#ffefaa'], 0.78);
    const seed = 47 + 4 * Math.cos(t) + 6 * bass;
    // A dark enamel ground gives the seed its own breathing space.
    c.save();
    c.globalCompositeOperation = 'source-over';
    const enamel = c.createRadialGradient(0, 0, 0, 0, 0, seed * 2.6);
    enamel.addColorStop(0, '#062534');
    enamel.addColorStop(0.68, '#040b24d9');
    enamel.addColorStop(1, '#040b2400');
    c.globalAlpha = 1;
    c.fillStyle = enamel;
    c.fillRect(-seed * 3, -seed * 3, seed * 6, seed * 6);
    c.restore();
    ring(c, seed * 2, gold, 0.94, 1);
    ring(c, seed * 2 + 5, gold, 0.57, 0.8);
    // Frame the seed with a golden-ratio ring and twelve hour marks.
    c.save();
    c.rotate(-angle * PHI);
    ring(c, seed * PHI, gold, 0.58, 0.9);
    c.fillStyle = gold;
    for (let i = 0; i < 72; i++) {
      c.globalAlpha = i % 6 === 0 ? 1 : 0.6;
      const size = i % 6 === 0 ? 3 : 1.3;
      c.fillRect(seed * PHI + 3.5, -size / 2, size, size);
      c.rotate(TAU / 72);
    }
    c.restore();
    ring(c, seed, frost, 0.95, 1.5);
    for (let i = 0; i < 6; i++) {
      ring(c, seed, frost, 0.95, 1.4, seed);
      jewel(c, seed, 0, 3 + pulse * 2, gold);
      jewel(c, seed * 2, 0, 2.8, gold);
      c.rotate(TAU / 6);
    }
    halo(c, 0, 0, 80, gold, 0.22 + pulse * 0.3);
    jewel(c, 0, 0, 9 + pulse * 6, gold);
    c.restore();

    // Low-resolution recursive zoom. Feed back the luminous ink only, never
    // the sky. A time-based decay keeps the exposure stable at different FPS.
    const e = this.echo;
    const { width: w, height: h } = e.canvas;
    const zoom = Math.exp(dt * (0.13 + bass * 0.24));
    e.save();
    const originY = h * (0.5 - lift / height);
    e.translate(w / 2, originY);
    e.rotate(dt * 0.057);
    e.scale(zoom, zoom);
    e.globalCompositeOperation = 'copy';
    e.drawImage(e.canvas, -w / 2, -originY);
    e.restore();
    const mix = 1 - Math.exp(-dt * 4.5);
    e.globalCompositeOperation = 'destination-out';
    e.globalAlpha = mix;
    e.fillRect(0, 0, w, h);
    e.globalCompositeOperation = 'lighter';
    e.globalAlpha = clamp(mix * (1.8 + air));
    e.drawImage(c.canvas, 0, 0, w, h);
    const b = this.bloom;
    b.globalCompositeOperation = 'copy';
    b.imageSmoothingQuality = 'medium';
    b.drawImage(e.canvas, 0, 0, b.canvas.width, b.canvas.height);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.drawImage(e.canvas, 0, 0, width, height);
    c.drawImage(b.canvas, 0, 0, width, height);
    drawFirmament(this.skyLayer, width, height, this.stars, this.motion, decagon);
    c.globalCompositeOperation = 'destination-over';
    c.drawImage(this.skyLayer.canvas, 0, 0, width, height);
    c.restore();
  }
}
