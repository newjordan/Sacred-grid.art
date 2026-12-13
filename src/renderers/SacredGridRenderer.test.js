// src/renderers/SacredGridRenderer.test.js
import SacredGridRenderer from './SacredGridRenderer';

describe('SacredGridRenderer.noise', () => {
  const makeRenderer = (noiseIntensity = 1) =>
    new SacredGridRenderer(null, { grid: { noiseIntensity } });

  it('matches the direct sin/cos formula the cache used to memoize', () => {
    const noiseIntensity = 1;
    const renderer = makeRenderer(noiseIntensity);
    const x = 12.34, y = -5.6, t = 789.1;
    const expected = noiseIntensity * Math.sin(x * 0.3 + t * 0.002) * Math.cos(y * 0.3 - t * 0.003);
    expect(renderer.noise(x, y, t)).toBeCloseTo(expected, 10);
  });

  it('is deterministic for repeated calls with the same inputs', () => {
    const renderer = makeRenderer(1);
    const first = renderer.noise(3, 4, 100);
    const second = renderer.noise(3, 4, 100);
    expect(second).toBe(first);
  });

  it('scales linearly with grid.noiseIntensity', () => {
    const base = makeRenderer(1).noise(1, 2, 3);
    const doubled = makeRenderer(2).noise(1, 2, 3);
    expect(doubled).toBeCloseTo(base * 2, 10);
  });

  it('stays within the expected [-intensity, intensity] range across many inputs', () => {
    const renderer = makeRenderer(1);
    for (let t = 0; t < 5000; t += 16.6667) {
      const value = renderer.noise(t * 0.37, t * 0.19, t);
      expect(value).toBeGreaterThanOrEqual(-1);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
});

// Exercise the actual legacy draw traversal, not a second scene or overlay.
describe('live preset rendering', () => {
  const preset = require('../presets/green_goblin.json');
  const makeRenderer = () => {
    const renderer = new SacredGridRenderer(null, JSON.parse(JSON.stringify(preset)));
    renderer.renderer = {
      width: 800, height: 600,
      drawCustomShape: jest.fn(),
    };
    return renderer;
  };

  it('passes scaled radii to recursive flower drawers and keeps stacked layers', () => {
    const r = makeRenderer();
    const original = JSON.stringify(r.settings);
    r.drawPrimaryShape(400, 300);
    const frames = r.renderer.drawCustomShape.mock.calls.map(([, params]) => params);
    expect(frames.filter(f => f.level === 0)).toHaveLength(2);
    expect(frames[1].shapeSettings.size).toBe(frames[0].shapeSettings.size / 2);
    expect(frames[2].shapeSettings.size).toBe(frames[0].shapeSettings.size / 4);
    expect(JSON.stringify(r.settings)).toBe(original);
  });

  it('uses the preset’s nested secondary harmonic ratio', () => {
    const r = makeRenderer();
    const { primary, secondary } = r.settings.shapes;
    secondary.stacking.mathRelationships = { useHarmonicRatios: true, harmonicRatio: '1:2' };
    r.drawSecondaryShape(400, 300);
    expect(r.renderer.drawCustomShape.mock.calls[0][1].radius).toBe(primary.size / 2);
    expect(secondary.size).toBe(preset.shapes.secondary.size);
  });

  it('evaluates noise once per vertex regardless of connection count', () => {
    const r = makeRenderer();
    r.generateGridPoints();
    const noise = jest.spyOn(r, 'noise');
    r.updateGridPoints();
    expect(r.gridConnections.length).toBeGreaterThan(r.gridPoints.length);
    expect(noise).toHaveBeenCalledTimes(r.gridPoints.length);
  });
});
