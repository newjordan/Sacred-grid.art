import {
  aggregateOrbitEnergy, extractAddressEnergy, TOTAL_ADDRESSES, ORBIT_COUNT,
  orbitsToGradientPalette, topKOrbits,
} from './F181HarmonicAddressing';

const clamp = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x));

// All time constants are in seconds. Integrate velocity rather than multiplying
// elapsed time by a changing audio level (which would make the flower jump).
export class ResonanceMotion {
  clock = 0;
  bass = 0;
  voice = 0;
  air = 0;
  pulse = 0;
  breath = 0;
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
    this.breath = follow(this.breath, this.bass, 0.45, 0.9);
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

// Glow Intensity's own slider caps it at 0-20 (see LineFactorySection.js), so
// derive it fresh from the current treble/beat energy each frame instead of
// accumulating onto the previous value - an accumulator with no matching
// decay only ever grows for as long as there's any treble energy at all.
export const computeHarmonicGlowIntensity = (trebleAtt, isBeat, responseIntensity) =>
  clamp(trebleAtt * 4 * responseIntensity + (isBeat ? 6 : 0), 0, 20);

// Derive one ephemeral frame from the unmodified editor settings. The same
// envelopes drive the grid, both shape trees, and optional lighting passes.
export function respondToGrid(base, motion, mode, beatMultiplier = 1.5) {
  const { bass, voice, air, pulse, breath, spectrum, orbits } = motion;
  if (mode === 'none' || !base.shapes || !base.grid) return base;
  const kick = clamp(pulse * beatMultiplier, 0, 2);
  const harmonic = mode === 'harmonic';
  let expansion = 0.12 * bass + 0.045 * kick;
  let ink = 0.21 * voice + 0.18 * air;
  let turn = 3 * voice;
  switch (mode) {
    case 'drive':
      expansion = 0.21 * bass + 0.08 * kick;
      ink = 0.48 * air + 0.3 * kick;
      turn = 10 * voice + 5 * bass;
      break;
    case 'pulse':
      expansion = 0.17 * kick;
      ink = 0.65 * kick;
      turn = 0;
      break;
    case 'breathe':
      expansion = 0.22 * breath;
      ink = 0.28 * breath;
      turn = 6 * breath;
      break;
    case 'contour':
      expansion = 0.06 * bass;
      ink = 0.72 * air;
      turn = 5 * air;
      break;
    case 'harmonic':
      expansion = 0.11 * bass + 0.08 * orbits[0];
      turn = 9 * (orbits[1] - orbits[2]);
      break;
    default: break;
  }
  const shape = (source, secondary) => {
    if (!source || (secondary && !source.enabled)) return source;
    return {
      ...source,
      size: source.size * (1 + (secondary ? expansion * 0.5 + 0.1 * voice : expansion)),
      rotation: source.rotation + (secondary ? -turn : turn),
      thickness: source.thickness * (1 + ink),
      opacity: clamp(source.opacity * (1 + ink)),
      vertexFrequencies: harmonic ? orbits : spectrum,
      vertexAudioIntensity: mode === 'contour' ? 0.32 : 0.07,
    };
  };
  const { grid, shapes, colors } = base;
  let palette = colors;
  let lineFactory = base.lineFactory;
  if (harmonic && orbits.some(e => e > 0.01)) {
    const top = topKOrbits(orbits, 3);
    const gradient = { ...colors.gradient };
    for (const key of ['lines', 'dots', 'shapes']) {
      gradient[key] = { ...gradient[key], colors: orbitsToGradientPalette(top, { baseLightness: key === 'dots' ? 0.6 : 0.45 }) };
    }
    palette = { ...colors, gradient };
    if (lineFactory?.glow) {
      const glow = lineFactory.glow;
      const light = computeHarmonicGlowIntensity(air, pulse > 0.75, 1);
      lineFactory = { ...lineFactory, glow: { ...glow, intensity: Math.max(glow.intensity, light) } };
    }
  }
  return {
    ...base, colors: palette, lineFactory,
    shapes: { ...shapes, primary: shape(shapes.primary, false), secondary: shape(shapes.secondary, true) },
    grid: {
      ...grid,
      connectionOpacity: clamp(grid.connectionOpacity * (1 + expansion + ink)),
      baseDotSize: grid.baseDotSize * (1 + expansion + ink),
      lineWidthMultiplier: grid.lineWidthMultiplier * (1 + ink * 0.5),
    },
  };
}
