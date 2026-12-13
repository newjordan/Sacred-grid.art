import React, { useState, useEffect, useRef } from 'react';
import AudioAnalyzer from './audioVisualizer/AudioAnalyzer';
import Icon from './components/Icon';

const demo = { url: `${process.env.PUBLIC_URL}/sample.mp3`, name: 'Vesica' };
const format = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const SacredGridAudio = ({ gridRef, guiVisible = true, responseIntensity = 1, beatMultiplier = 1.5 }) => {
  const audio = useRef(null);
  const file = useRef(null);
  const graph = useRef(null);
  const [track, setTrack] = useState(demo);
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState('react');
  const [finish, setFinish] = useState('resonance');
  const [gain, setGain] = useState(responseIntensity);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => () => {
    graph.current?.dispose();
    graph.current = null;
  }, []);
  useEffect(() => () => {
    if (track !== demo) URL.revokeObjectURL(track.url);
  }, [track]);

  // The renderer merges this transient channel with the current preset.
  // Opening the editor must never stop analysis or swap the drawing loop.
  useEffect(() => {
    const grid = gridRef.current;
    grid?.updateSettings({ live: { analyzer: graph.current, mode, gain, finish, beatMultiplier, controls: guiVisible } });
    return () => grid?.updateSettings({ live: null });
  }, [gridRef, mode, gain, playing, guiVisible, finish, beatMultiplier]);

  const play = () => {
    setError('');
    // A media element can have just one source node. Build it in the user
    // gesture, then keep the element and its context across all mode changes.
    if (!graph.current) {
      const analyzer = new AudioAnalyzer({ smoothingTimeConstant: 0.52 });
      if (!analyzer.connectAudio(audio.current)) {
        analyzer.dispose();
        setError('Audio analysis is unavailable in this browser.');
        return;
      }
      graph.current = analyzer;
    }
    graph.current.resume();
    audio.current.play().catch(err => {
      if (err.name !== 'AbortError') setError('Unable to play this track. Try another audio file.');
    });
  };

  const load = next => {
    audio.current.pause();
    setTrack(next);
    setDuration(0);
    setTime(0);
    // Set src only here after the initial demo. A second assignment from
    // React after play() would cancel playback on the new source.
    audio.current.src = next.url;
    play();
  };

  return <>
    <audio ref={audio} loop preload="metadata" src={demo.url}
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onLoadedMetadata={e => setDuration(Number.isFinite(e.target.duration) ? e.target.duration : 0)}
      onTimeUpdate={e => setTime(e.target.currentTime)}
      onError={() => { setPlaying(false); setError('Unable to play this track. Try another audio file.'); }} />
    {guiVisible && <section className="sg-deck" aria-label="Audio visualization">
      {error && <div role="alert">{error}</div>}
      <div className="sg-player">
        <button className="sg-play" aria-label={playing ? 'Pause' : 'Play'} onClick={() => playing ? audio.current.pause() : play()}>
          <Icon name={playing ? 'pause' : 'play'} size={19} />
        </button>
        <div className="sg-track">
          <div className="sg-meta">
            <strong title={track.name}>{track.name}</strong>
            <span>{format(time)} / {format(duration)}</span>
          </div>
          <input aria-label="Seek" type="range" min="0" max={duration} step="0.01" value={time}
            style={{ '--progress': `${duration ? time / duration * 100 : 0}%` }}
            onChange={e => { audio.current.currentTime = +e.target.value; setTime(+e.target.value); }} />
        </div>
        {track !== demo && <button title="Play demo" onClick={() => load(demo)}><Icon name="reset" /></button>}
        <button className="sg-upload" title="Open audio file" onClick={() => file.current.click()}>
          <Icon name="upload" /><span>Open audio</span>
        </button>
        <input hidden ref={file} type="file" accept="audio/*" onChange={e => {
          const f = e.target.files[0];
          if (f) load({ name: f.name, url: URL.createObjectURL(f) });
          e.target.value = '';
        }} />
      </div>
      <div className="sg-response">
        <label className="sg-mode">
          <span>Finish</span>
          <select aria-label="Grid finish" value={finish} onChange={e => setFinish(e.target.value)}>
            <option value="classic">Original</option>
            <option value="luminous">Luminous</option>
            <option value="resonance">Resonance</option>
            <option value="decagon">Decagon</option>
          </select>
          <Icon name="down" size={15} />
        </label>
        <label className="sg-mode">
          <span>Response</span>
          <select aria-label="Visualization mode" value={mode} onChange={e => setMode(e.target.value)}>
            <option value="react">Reactive</option>
            <option value="drive">Drive</option>
            <option value="pulse">Pulse</option>
            <option value="breathe">Breathe</option>
            <option value="contour">Contour</option>
            <option value="harmonic">F181 Harmonic</option>
            <option value="none">No reaction</option>
          </select>
          <Icon name="down" size={15} />
        </label>
        <label className="sg-gain">
          <span>Intensity <span className="sg-percent">{Math.round(gain * 100)}%</span></span>
          <input aria-label="Intensity" type="range" min="0" max="2" step="0.01" value={gain}
            disabled={mode === 'none'} style={{ '--progress': `${gain * 50}%` }}
            onChange={e => setGain(+e.target.value)} />
        </label>
      </div>
    </section>}
  </>;
};

export default SacredGridAudio;
