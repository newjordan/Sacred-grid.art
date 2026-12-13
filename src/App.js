import React, { useState, useEffect, useRef } from 'react';
import SacredGrid from './SacredGrid';
import SacredGridAudio from './SacredGridAudio';
import Icon from './components/Icon';
import './App.css';

function App() {
  const [editor, setEditor] = useState(false);
  const [fs, setFs] = useState(false);
  const [visible, setVisible] = useState(true);
  const gridRef = useRef(null);

  useEffect(() => {
    const fullscreen = () => setFs(!!document.fullscreenElement);
    const keyboard = e => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.target.matches?.('input:not([type=range]), textarea, [contenteditable]')) return;
      if (e.key.toLowerCase() === 'h') setVisible(v => !v);
    };
    document.addEventListener('fullscreenchange', fullscreen);
    document.addEventListener('keydown', keyboard);
    return () => {
      document.removeEventListener('fullscreenchange', fullscreen);
      document.removeEventListener('keydown', keyboard);
    };
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(console.error);
    else document.documentElement.requestFullscreen().catch(console.error);
  };

  return (
    <div className="App">
      <SacredGrid ref={gridRef} controlsVisible={visible && editor} guiVisible={visible && editor} />
      <SacredGridAudio gridRef={gridRef} guiVisible={visible && !editor} active={!editor} />
      {visible && !editor && (
        <div className="sg-brand"><Icon name="flower" size={38} />Sacred Grid</div>
      )}
      <nav className={`sg-actions${editor || !visible ? ' bottom' : ''}`} aria-label="View">
        {visible && <>
          <button className="sg-switch" onClick={() => setEditor(!editor)}>
            <Icon name={editor ? 'audio' : 'grid'} />{editor ? 'Audio Mode' : 'Grid editor'}
          </button>
          {document.fullscreenEnabled && <button title={fs ? 'Exit fullscreen' : 'Fullscreen'} onClick={toggleFullscreen}>
            <Icon name={fs ? 'shrink' : 'expand'} />
          </button>}
        </>}
        <button className={visible ? '' : 'sg-reveal'} title={visible ? 'Hide controls (H)' : 'Show controls (H)'}
          onClick={() => setVisible(!visible)}><Icon name={visible ? 'eye' : 'sliders'} /></button>
      </nav>
    </div>
  );
}

export default App;
