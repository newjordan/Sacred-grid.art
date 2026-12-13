import React from 'react';

const paths = {
  play: 'M6 4 Q6 2 8 3 L21 11 Q22 12 21 13 L8 21 Q6 22 6 20Z',
  pause: 'M5 4h5v16H5z M14 4h5v16h-5z',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  audio: 'M3 10v4m4-8v12m5-16v20m5-15v10m4-7v4',
  expand: 'M3 9V4h5m8 0h5v5m0 6v5h-5M8 20H3v-5',
  shrink: 'M8 4v5H3m18 0h-5V4m0 16v-5h5M3 15h5v5',
  eye: 'M2 12Q12 -4 22 12Q12 28 2 12Z M15 12a3 3 0 1 0 -6 0a3 3 0 1 0 6 0',
  sliders: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  down: 'M6 9l6 6 6-6',
  reset: 'M3 10a9 9 0 1 1 2 8M3 4v6h6',
};

export default function Icon({ name, size = 18 }) {
  const filled = name === 'play' || name === 'pause';
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor"
    strokeWidth={name === 'flower' ? .72 : 1.65} strokeLinecap="round" strokeLinejoin="round" fill="none">
    {name === 'flower' ? <>
      <circle cx="12" cy="12" r="5.6" />
      {Array.from({ length: 6 }, (_, i) => <circle key={i} cx="12" cy="6.4" r="5.6" transform={`rotate(${i * 60} 12 12)`} />)}
    </> : <path d={paths[name]} fill={filled ? 'currentColor' : 'none'} />}
  </svg>;
}
