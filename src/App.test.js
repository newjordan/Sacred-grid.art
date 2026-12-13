import { render, screen, fireEvent } from '@testing-library/react';
import App from './App';

// jsdom has no Canvas2D; exercise the real editor and its settings without a draw loop.
jest.mock('./hooks/useSacredGridAnimation', () => () => ({ renderer: null }));

beforeEach(async () => {
  render(<App />);
  // Let the initial Green Flower preset import settle before interacting.
  await screen.findByText('Vesica');
});

test('starts in Resonance with a demo ready, without autoplay', () => {
  expect(screen.getByLabelText('Grid finish')).toHaveValue('resonance');
  expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
  expect(screen.getByText('Vesica')).toBeInTheDocument();
  expect(screen.queryByText(/Sacred Grid Controls/i)).not.toBeInTheDocument();
});

test('grid editor and audio view retain the chosen response', () => {
  fireEvent.change(screen.getByLabelText('Grid finish'), { target: { value: 'decagon' } });
  fireEvent.click(screen.getByText(/Grid editor/i));
  expect(screen.getByText(/Sacred Grid Controls/i)).toBeInTheDocument();
  expect(screen.queryByText('Vesica')).not.toBeInTheDocument();
  fireEvent.click(screen.getByText(/Done editing/i));
  expect(screen.getByLabelText('Grid finish')).toHaveValue('decagon');
});

test('the eye and H hide and restore the player without resetting intensity', () => {
  fireEvent.change(screen.getByRole('slider', { name: 'Intensity' }), { target: { value: '1.32' } });
  fireEvent.click(screen.getByRole('button', { name: /hide controls/i }));
  expect(screen.queryByText('Vesica')).not.toBeInTheDocument();
  fireEvent.keyDown(document.body, { key: 'h' });
  expect(screen.getByRole('slider', { name: 'Intensity' })).toHaveValue('1.32');
});

test('audio mode retains the original live grid modes', () => {
  const select = screen.getByLabelText('Visualization mode');
  const options = Array.from(select.options).map(o => o.value);
  expect(options).toEqual(expect.arrayContaining(['none', 'react', 'drive', 'pulse', 'breathe', 'contour', 'harmonic']));
  fireEvent.change(select, { target: { value: 'none' } });
  expect(screen.getByRole('slider', { name: 'Intensity' })).toBeDisabled();
});
