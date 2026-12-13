// src/audioVisualizer/GridAudioConnector.js
import React, { useEffect, useRef, useState } from 'react';
import AudioAnalyzer from './AudioAnalyzer';
import { ResonanceMotion, respondToGrid } from './GridResponse';

const clamp = (val, min, max) => Math.min(Math.max(val, min), max);

export { computeHarmonicGlowIntensity } from './GridResponse';

const GridAudioConnector = ({
  analyzer: externalAnalyzer,
  audioUrl = null,
  audioElement = null,
  getSettings = () => ({}),
  onUpdateSettings = () => {},
  fftSize = 2048,
  children,
  responseIntensity = 0.5,
  beatMultiplier = 1.5,
  visualizationMode = 'react'
}) => {
  const [internalAnalyzer, setAnalyzer] = useState(null);
  const analyzer = externalAnalyzer || internalAnalyzer;
  const motion = useRef(null);
  if (!motion.current) motion.current = new ResonanceMotion();

  useEffect(() => {
    if (externalAnalyzer !== undefined) return;
    const audioAnalyzer = new AudioAnalyzer({
      fftSize,
      audioUrl,
      onError: (msg, err) => console.error('Audio error:', msg, err),
    });

    setAnalyzer(audioAnalyzer);

    if (audioElement) {
      audioAnalyzer.connectAudio(audioElement);
    } else {
      audioAnalyzer.initialize();
    }

    return () => audioAnalyzer.dispose();
  }, [audioUrl, audioElement, fftSize, externalAnalyzer]);

  useEffect(() => {
    if (!analyzer || visualizationMode === 'none') return;
    let animationFrame;
    let last = performance.now();
    const update = now => {
      const dt = clamp((now - last) / 1000, 0, 0.1);
      last = now;
      if (analyzer.updateAudioData()) {
        const settings = getSettings();
        motion.current.step(dt, analyzer.getAudioData(), responseIntensity, analyzer.audioContext.sampleRate);
        if (settings) onUpdateSettings(respondToGrid(settings, motion.current, visualizationMode, beatMultiplier));
      }
      animationFrame = requestAnimationFrame(update);
    };
    animationFrame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(animationFrame);
  }, [analyzer, beatMultiplier, responseIntensity, visualizationMode, getSettings, onUpdateSettings]);

  return <>{children}</>;
};

export default GridAudioConnector;
