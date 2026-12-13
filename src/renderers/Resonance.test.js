import { rosePoint } from './HarmonicRose';
import AudioAnalyzer from '../audioVisualizer/AudioAnalyzer';
import { drawFirmament } from './Resonance';
import { ResonanceMotion, respondToGrid } from '../audioVisualizer/GridResponse';

it.each([44100, 48000])('separates vocals from kicks at %i Hz and reports each beat only once', sampleRate => {
  const analyzer = new AudioAnalyzer();
  analyzer.audioContext = { sampleRate };
  analyzer.frequencyData = new Uint8Array(1024);
  analyzer.analyser = { fftSize: 2048, getByteFrequencyData() {}, getByteTimeDomainData() {} };
  analyzer.isInitialized = analyzer.isPlaying = true;
  analyzer.frequencyData[40] = 220;
  for (let i = 0; i < 15; i++) analyzer.updateAudioData();
  expect(analyzer.mid).toBeGreaterThan(0);
  expect(analyzer.bass).toBe(0);
  expect(analyzer.treble).toBe(0);
  analyzer.frequencyData[4] = 255;
  analyzer.updateAudioData();
  expect(analyzer.getAudioData().isBeat).toBe(true);
  expect(analyzer.getAudioData().isBeat).toBe(true);
  analyzer.updateAudioData();
  expect(analyzer.getAudioData().isBeat).toBe(false);
});

const signal = {
  energyBands: { bass: 1.6, mid: 0.9, treble: 0.3 },
  frequencyData: new Uint8Array(1024).fill(180, 2, 12),
};

test('envelopes are time-based, bounded and settle back to idle on pause', () => {
  const atRate = fps => {
    const motion = new ResonanceMotion();
    for (let i = 0; i < fps; i++) motion.step(1 / fps, signal, 2, 48000);
    return motion;
  };
  const slow = atRate(30);
  const fast = atRate(120);
  expect(slow.bass).toBeCloseTo(fast.bass, 5);
  expect(slow.voice).toBeCloseTo(fast.voice, 5);
  expect(slow.bass).toBeLessThanOrEqual(1);
  expect(Math.max(...slow.orbits)).toBeGreaterThan(0);
  slow.step(0.016, { ...signal, isBeat: true }, 2, 48000);
  expect(slow.pulse).toBe(1);
  for (let i = 0; i < 180; i++) slow.step(1 / 30, null, 2);
  expect(Math.max(slow.bass, slow.voice, slow.air, slow.pulse, ...slow.orbits, ...slow.spectrum)).toBeLessThan(0.001);
});

test('zero intensity leaves only the ambient motion', () => {
  const motion = new ResonanceMotion();
  motion.step(0.05, { ...signal, isBeat: true }, 0, 48000);
  const idle = new ResonanceMotion();
  idle.step(0.05, null, 0);
  expect(motion.clock).toBe(idle.clock);
  expect(Math.max(motion.bass, motion.voice, motion.air, motion.pulse, ...motion.orbits, ...motion.spectrum)).toBe(0);
});

it.each([3, 5, 6, 10, 12])('closes the rose under a 1/%i rotation at every fold', n => {
  const turn = 2 * Math.PI / n;
  for (const twist of [-160, -30, 45]) {
    for (const u of [-turn / 2, 0.15, turn / 2]) {
      const [x, y] = rosePoint(u, n, 265, 137, twist, 22);
      const [nextX, nextY] = rosePoint(u + turn, n, 265, 137, twist, 22);
      expect(nextX).toBeCloseTo(x * Math.cos(turn) - y * Math.sin(turn), 8);
      expect(nextY).toBeCloseTo(x * Math.sin(turn) + y * Math.cos(turn), 8);
    }
  }
});

test('the sky draws live geometry in silence and responds to the active orbit at the same time', () => {
  const stars = [{ x: 200, y: 100, phase: 0.4, depth: 0.5, size: 1 }];
  const project = (clock, energy) => {
    const motion = new ResonanceMotion();
    motion.clock = clock;
    motion.orbits[0] = energy;
    const c = {
      canvas: { width: 980, height: 588 },
      save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
      beginPath() {}, moveTo() {}, stroke() {}, quadraticCurveTo() {}, fill() {},
      createRadialGradient: jest.fn(() => ({ addColorStop() {} })),
      fillRect: jest.fn(), bezierCurveTo: jest.fn(),
    };
    drawFirmament(c, 1000, 600, stars, motion, false);
    return {
      star: c.fillRect.mock.calls[1],
      thread: c.bezierCurveTo.mock.calls[0],
      sky: c.createRadialGradient.mock.calls[0],
    };
  };
  const idle = project(1, 0);
  expect(project(1, 0)).toEqual(idle);
  const later = project(2, 0);
  expect(later.star).not.toEqual(idle.star);
  expect(later.thread).not.toEqual(idle.thread);
  expect(later.sky).not.toEqual(idle.sky);
  const active = project(1, 1);
  expect(active.star).not.toEqual(idle.star);
  expect(active.thread).not.toEqual(idle.thread);
});

it.each(['react', 'drive', 'pulse', 'breathe', 'contour', 'harmonic'])('%s modulates both layers and the grid without changing the design', mode => {
  const preset = require('../presets/green_goblin.json');
  const original = JSON.stringify(preset);
  const motion = new ResonanceMotion();
  motion.step(0.1, { ...signal, isBeat: true }, 1, 48000);
  const frame = respondToGrid(preset, motion, mode);
  for (const key of ['primary', 'secondary']) {
    expect(frame.shapes[key].size).toBeGreaterThan(preset.shapes[key].size);
    expect(frame.shapes[key].vertices).toBe(preset.shapes[key].vertices);
    expect(frame.shapes[key].fractal).toEqual(preset.shapes[key].fractal);
  }
  expect(frame.grid.baseDotSize).toBeGreaterThan(preset.grid.baseDotSize);
  expect(JSON.stringify(preset)).toBe(original);
  expect(respondToGrid(preset, motion, 'none')).toBe(preset);
});
