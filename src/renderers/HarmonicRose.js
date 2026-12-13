import { ORBIT_COUNT } from '../audioVisualizer/F181HarmonicAddressing';

const TAU = 2 * Math.PI;
const PHI = (1 + Math.sqrt(5)) / 2;
const SAMPLES = 80;

// A carrier rotating once around the origin plus two counter-rotating
// sidebands. All frequencies are 1 mod n, so rotating by 2π/n reproduces
// the curve exactly. The second harmonic pinches the tips into an ogee.
export function rosePoint(u, n, radius, depth, twist, overtone) {
  const a = u * n;
  const radial = radius + depth * Math.cos(a) + overtone * Math.cos(2 * a);
  const lateral = twist * Math.sin(a) + overtone * Math.sin(2 * a);
  return [radial * Math.cos(u) - lateral * Math.sin(u),
    radial * Math.sin(u) + lateral * Math.cos(u)];
}

// Sample only one sector. Canvas rotates that same sector around the seed,
// keeping the knot closed and the cost of trigonometry independent of n.
export function harmonicRose(c, n, angle, motion, warm) {
  const { clock, voice, bass, air, orbits } = motion;
  const phase = clock * 0.37;
  const fold = Math.sin(phase / PHI);
  const radius = 264 + 10 * fold + 6 * bass;
  const ink = c.createRadialGradient(0, 0, 80, 0, 0, 455);
  const stops = warm ? ['#532075', '#c44987', '#ff9359', '#ffe2a3', '#fff4da'] :
    ['#262887', '#335cff', '#02c3df', '#3dffb4', '#fff9ba'];
  stops.forEach((color, i) => ink.addColorStop(i / (stops.length - 1), color));
  c.save();
  c.rotate(angle);
  c.lineJoin = 'round';
  c.strokeStyle = ink;
  for (let i = 0; i < ORBIT_COUNT; i++) {
    const f = i / (ORBIT_COUNT - 1);
    const energy = orbits[i];
    const depth = 109 + 38 * Math.cos(f * Math.PI) + 5 * voice + 7 * energy;
    const twist = (69 * Math.sin(phase + f * Math.PI / PHI) - 112 + 35 * voice) * 6 / n;
    const overtone = (15 + 9 * fold + 6 * air) * (1 - 2 * f);
    const sector = new Path2D();
    for (let k = 0; k <= SAMPLES; k++) {
      const u = (k / SAMPLES - 0.5) * TAU / n;
      const [x, y] = rosePoint(u, n, radius, depth, twist, overtone);
      if (k === 0) sector.moveTo(x, y);
      else sector.lineTo(x, y);
    }
    c.save();
    c.rotate((f - 0.5) * (0.66 + 0.43 * fold) / n);
    const edge = i === 0 || i === ORBIT_COUNT - 1;
    c.globalAlpha = edge ? 0.95 : 0.23 + 0.27 * energy;
    c.lineWidth = edge ? 1.5 : 0.95;
    for (let j = 0; j < n; j++) {
      c.stroke(sector);
      c.rotate(TAU / n);
    }
    if (i === 0) {
      // Send a bead and its fading satellites along the actual outer curve.
      // Parameter offsets keep all petals in phase through changing folds.
      c.fillStyle = '#fff6bd';
      for (let k = 0; k < 9; k++) {
        const u = (phase * PHI - k * 0.074) / n;
        const [x, y] = rosePoint(u, n, radius, depth, twist, overtone);
        const r = k === 0 ? 3.2 + air * 2 : 1.9 - 0.14 * k;
        c.globalAlpha = 1 - k / 10;
        c.beginPath();
        for (let j = 0; j < n; j++) {
          c.moveTo(x + r, y);
          c.arc(x, y, r, 0, TAU);
          c.rotate(TAU / n);
        }
        c.fill();
      }
    }
    c.restore();
  }
  c.restore();
}
