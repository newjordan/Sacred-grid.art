import Grid from '../../src/renderers/SacredGridRenderer';
import Resonance from '../../src/renderers/Resonance';
import AudioAnalyzer from '../../src/audioVisualizer/AudioAnalyzer';
import flower from '../../src/green_flower_2.json';

// Read the actual soundtrack in Chromium, without relying on real-time playback.
async function spectra(samples, rate, n) {
  const audio = new OfflineAudioContext(1, samples.length / 2 + 2048, rate);
  const source = audio.createBufferSource();
  source.buffer = audio.createBuffer(1, samples.length / 2, rate);
  const mono = source.buffer.getChannelData(0);
  for (let i = 0; i < mono.length; i++) mono[i] = (samples[2*i] + samples[2*i+1]) / 2;
  const fft = audio.createAnalyser();
  fft.smoothingTimeConstant = 0.15;
  fft.minDecibels = -87;
  fft.maxDecibels = -20;
  source.connect(fft).connect(audio.destination);
  source.start();
  const bins = Array.from({ length: n }, () => new Uint8Array(fft.frequencyBinCount));
  const reads = bins.map((data, frame) => audio.suspend(frame / 30 + 1024 / rate).then(() => {
    fft.getByteFrequencyData(data);
    return audio.resume();
  }));
  await Promise.all([audio.startRendering(), ...reads]);
  return bins;
}
const ease = t => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, t)))) / 2;
const windowCue = (f, a, b, c, d) => ease((f-a)/(b-a)) * ease((d-f)/(d-c));

window.stage = async ({sound, rate, hits, waves}) => {
  const samples = new Float32Array(Uint8Array.from(atob(sound), c => c.charCodeAt(0)).buffer);
  const bins = await spectra(samples, rate, waves.length);
  const analyzer = new AudioAnalyzer();
  analyzer.audioContext = { sampleRate: rate };
  analyzer.analyser = { fftSize: 2048 };
  const kicks = new Set(hits.map(b => Math.round(b * 12.5)));
  let f = 0;
  analyzer.updateAudioData = () => {
    analyzer.frequencyData = bins[Math.max(0, f)];
    analyzer.calculateEnergyBands();
    analyzer.isBeat = kicks.has(f);
    return true;
  };
  flower.live = {analyzer, gain: 1, mode: 'react', beatMultiplier: 1.3};
  flower.xyGrid.showLabels = false;
  const grid = new Grid(document.body, flower);
  grid.initialize();
  grid.stopAnimation();
  const c = grid.renderer.ctx;
  // Adjust the virtual lens before rasterization so even macro shots retain
  // the full resolution of every filament and the feedback follows the lens.
  class Lens extends Resonance {
    prepare(renderer, settings) {
      const frame = super.prepare(renderer, settings);
      const wub = waves[Math.max(0, f)];
      const drop = windowCue(f, 96, 100, 492, 500);
      const macro = 2.65 * (1 - ease(f / 31) + ease((f-581)/19))
        + 1.36 * windowCue(f, 76, 97, 99, 106)
        + 2.34 * windowCue(f, 268, 297, 300, 320)
        + 1.6 * windowCue(f, 467, 497, 499, 508);
      const end = windowCue(f, 498, 515, 578, 595);
      this.scale *= 0.93 + macro + drop * (0.036 + 0.115 * wub) + 0.1 * this.motion.pulse - 0.13 * end;
      this.lift = end * 81;
      frame.shapes.primary.rotation += 32 * Math.sin(f * Math.PI / 145) + macro * 12;
      return frame;
    }
  }
  grid.resonance = new Lens();
  // Fixed frame clock in this isolated page, including a short trail pre-roll.
  performance.now = () => (f + 30) * 1000 / 30;
  window.paint = (index, capture) => {
    f = index;
    flower.live.finish = f >= 300 && f < 500 ? 'decagon' : 'resonance';
    grid.time = 3900 + f * 1000 / 30 * flower.animation.speed;
    grid.drawFrame();
    if (f >= 502) {
      const alpha = windowCue(f, 502, 518, 578, 590);
      c.save();
      c.globalAlpha = alpha;
      c.translate(540, 1180 + 24 * (1-alpha));
      c.font = '54px "Liberation Serif", serif';
      c.textAlign = 'center';
      c.letterSpacing = '9px';
      c.fillStyle = '#ffe3ab';
      c.shadowBlur = 16;
      c.shadowColor = '#ffab55aa';
      c.fillText('SACRED-GRID.ART', 4, 0, 845);
      for (let side = 0; side < 2; side++) {
        c.scale(-1, 1);
        c.fillRect(20, -75, 148 * alpha, 1.5);
      }
      c.rotate(Math.PI / 4);
      c.fillRect(-57, -57, 8, 8);
      c.restore();
    }
    return capture ? c.canvas.toDataURL('image/jpeg', 0.977).split(',')[1] : null;
  };
  return [c.canvas.width, c.canvas.height, bins[105].reduce((a,b) => a+b, 0)];
};
