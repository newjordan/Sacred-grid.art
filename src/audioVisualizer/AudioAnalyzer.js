// src/audioVisualizer/AudioAnalyzer.js
// This class handles audio analysis with Web Audio API

class AudioAnalyzer {
  constructor(options = {}) {
    this.audioContext = null;
    this.analyser = null;
    this.source = null;
    this.isInitialized = false;
    this.isPlaying = false;
    this.audioElement = null;
    
    // Configuration with defaults
    this.config = {
      fftSize: options.fftSize || 2048,
      smoothingTimeConstant: options.smoothingTimeConstant || 0.8,
      minDecibels: options.minDecibels || -100,
      maxDecibels: options.maxDecibels || -30,
      audioUrl: options.audioUrl || null,
      onAudioLoaded: options.onAudioLoaded || (() => {}),
      onError: options.onError || console.error
    };
    
    // Frequency and time-domain data arrays
    this.frequencyData = null;
    this.timeData = null;
    
    // Beat detection properties
    this.beatDetectionThreshold = options.beatDetectionThreshold || 1.15;
    this.beatDetectionHistory = [];
    this.beatDetectionHistorySize = options.beatDetectionHistorySize || 10;
    this.lastBeatTime = -Infinity;
    this.isBeat = false;
    this.beatCooldownMs = options.beatCooldownMs || 250; // Min time between beats (ms)
    
    // Energy bands
    this.bass = 0;
    this.mid = 0;
    this.treble = 0;
    
    // Smoothed values (attenuated)
    this.bassAtt = 0;
    this.midAtt = 0;
    this.trebleAtt = 0;
    
    // Smoothing for energy values
    this.energySmoothing = 0.8; // Higher = more smoothing
    
    // Bind methods
    this.initialize = this.initialize.bind(this);
    this.connectAudio = this.connectAudio.bind(this);
    this.connectStream = this.connectStream.bind(this);
    this.loadAudio = this.loadAudio.bind(this);
    this.analyzeBeat = this.analyzeBeat.bind(this);
    this.getAudioData = this.getAudioData.bind(this);
    this.disconnectAudio = this.disconnectAudio.bind(this);
    this.updateAudioData = this.updateAudioData.bind(this);
  }
  
  /**
   * Initialize the audio context and analyzer
   */
  initialize() {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      this.audioContext = new AudioContext();
      this.analyser = this.audioContext.createAnalyser();
      
      // Configure analyzer node
      this.analyser.fftSize = this.config.fftSize;
      this.analyser.smoothingTimeConstant = this.config.smoothingTimeConstant;
      this.analyser.minDecibels = this.config.minDecibels;
      this.analyser.maxDecibels = this.config.maxDecibels;
      
      // Initialize data arrays
      this.frequencyData = new Uint8Array(this.analyser.frequencyBinCount);
      this.timeData = new Uint8Array(this.analyser.frequencyBinCount);
      
      this.isInitialized = true;
      
      // Connect to audio source if URL was provided
      if (this.config.audioUrl) {
        this.loadAudio(this.config.audioUrl);
      }
      
      return true;
    } catch (error) {
      this.config.onError('Failed to initialize audio analyzer:', error);
      return false;
    }
  }
  
  /**
   * Connect to an existing audio element
   * @param {HTMLAudioElement} audioElement - The audio element to analyze
   */
  connectAudio(audioElement) {
    if (!this.isInitialized) {
      if (!this.initialize()) return false;
    }
    
    try {
      // Disconnect any existing source
      if (this.source) {
        this.disconnectAudio();
      }
      
      this.audioElement = audioElement;
      
      // Create new media element source
      this.source = this.audioContext.createMediaElementSource(audioElement);
      
      // Connect nodes: source -> analyzer -> destination
      this.source.connect(this.analyser);
      this.analyser.connect(this.audioContext.destination);
      
      this.isPlaying = !audioElement.paused;
      
      // Set up event listeners
      const play = () => {
        this.isPlaying = true;
        this.resume();
      };
      const stop = () => { this.isPlaying = false; };
      audioElement.addEventListener('play', play);
      audioElement.addEventListener('pause', stop);
      audioElement.addEventListener('ended', stop);
      this.detach = () => {
        audioElement.removeEventListener('play', play);
        audioElement.removeEventListener('pause', stop);
        audioElement.removeEventListener('ended', stop);
      };

      return true;
    } catch (error) {
      this.config.onError('Error connecting audio:', error);
      return false;
    }
  }
  
  /**
   * Load audio from URL
   * @param {string} url - URL of the audio file to load
   */
  loadAudio(url) {
    const audio = new Audio();
    audio.crossOrigin = "anonymous";
    audio.src = url;
    
    audio.addEventListener('canplaythrough', () => {
      this.connectAudio(audio);
      this.config.onAudioLoaded(audio);
    });
    
    audio.addEventListener('error', (err) => {
      this.config.onError('Error loading audio:', err);
    });
    
    return audio;
  }

  /**
   * Connect a MediaStream for analysis only.
   * This intentionally avoids audioContext.destination to prevent feedback
   * when the stream comes from tab/system capture.
   * @param {MediaStream} stream - Stream containing at least one audio track
   */
  connectStream(stream) {
    if (!this.isInitialized) {
      if (!this.initialize()) return false;
    }

    try {
      if (this.source) {
        this.disconnectAudio();
      }

      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        this.config.onError('Stream contains no audio tracks.');
        return false;
      }

      const audioOnly = new MediaStream(audioTracks);
      this.source = this.audioContext.createMediaStreamSource(audioOnly);
      this.source.connect(this.analyser);
      this.audioElement = null;
      this.capturedStream = stream;
      this.isPlaying = true;

      if (this.audioContext.state === 'suspended') {
        this.audioContext.resume();
      }

      return true;
    } catch (error) {
      this.config.onError('Error connecting stream:', error);
      return false;
    }
  }
  
  /**
   * Disconnect and clean up audio source
   */
  dispose() {
    this.disconnectAudio();
    this.analyser?.disconnect();
    if (this.audioContext && this.audioContext.state !== 'closed') this.audioContext.close();
    this.isInitialized = false;
  }

  disconnectAudio() {
    this.detach?.();
    this.detach = null;
    this.audioElement = null;
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    if (this.capturedStream) {
      this.capturedStream.getTracks().forEach((track) => track.stop());
      this.capturedStream = null;
    }
    this.isPlaying = false;
  }
  
  /**
   * Update audio data arrays (call this in animation frame)
   */
  updateAudioData() {
    if (!this.isInitialized || !this.isPlaying) return false;
    
    // Get frequency data
    this.analyser.getByteFrequencyData(this.frequencyData);
    
    // Get waveform data
    this.analyser.getByteTimeDomainData(this.timeData);
    
    // Calculate energy in different frequency bands
    this.calculateEnergyBands();
    
    // Detect beats
    this.isBeat = this.analyzeBeat();
    
    return true;
  }
  
  /**
   * Calculate energy values in different frequency bands
   */
  calculateEnergyBands() {
    if (!this.frequencyData) return;
    
    // FFT bins are linear in Hz, not in musical pitch. Keep vocals out
    // of the kick detector even when the device changes sample rate.
    const binHz = this.audioContext.sampleRate / this.analyser.fftSize;
    const band = (low, high) => {
      const first = Math.max(1, Math.ceil(low / binHz));
      const end = Math.min(this.frequencyData.length, Math.ceil(high / binHz));
      let sum = 0;
      for (let i = first; i < end; i++) sum += this.frequencyData[i] ** 2;
      return Math.sqrt(sum / Math.max(1, end - first)) / 255;
    };
    const bassAvg = band(20, 200);
    const midAvg = band(200, 2500);
    const trebleAvg = band(2500, 14000);
    this.kickEnergy = bassAvg;

    // Apply scaling to make values more useful (centered around 1.0)
    const bassScaled = bassAvg * 3.0; 
    const midScaled = midAvg * 3.0;
    const trebleScaled = trebleAvg * 3.0;
    
    // Update values with smoothing
    this.bass = this.bass * this.energySmoothing + bassScaled * (1 - this.energySmoothing);
    this.mid = this.mid * this.energySmoothing + midScaled * (1 - this.energySmoothing);
    this.treble = this.treble * this.energySmoothing + trebleScaled * (1 - this.energySmoothing);
    
    // Update attenuated values with more smoothing
    const attSmoothing = this.energySmoothing * 1.2; // More smoothing for attenuated values
    this.bassAtt = Math.max(this.bass, this.bassAtt * attSmoothing + this.bass * (1 - attSmoothing));
    this.midAtt = Math.max(this.mid, this.midAtt * attSmoothing + this.mid * (1 - attSmoothing));
    this.trebleAtt = Math.max(this.treble, this.trebleAtt * attSmoothing + this.treble * (1 - attSmoothing));
  }
  
  /**
   * Detect beats in the audio
   * @returns {boolean} - True if a beat was detected
   */
  analyzeBeat() {
    if (!this.frequencyData) return false;
    
    const bassEnergy = this.kickEnergy;

    // Add energy to history
    this.beatDetectionHistory.push(bassEnergy);
    
    // Keep history at the right size
    if (this.beatDetectionHistory.length > this.beatDetectionHistorySize) {
      this.beatDetectionHistory.shift();
    }
    
    // Need enough history to detect beats
    if (this.beatDetectionHistory.length < this.beatDetectionHistorySize) {
      return false;
    }
    
    // Calculate average energy from history
    const avgEnergy = this.beatDetectionHistory.reduce((a, b) => a + b, 0) / 
                       this.beatDetectionHistory.length;
    
    // Check if current energy is significantly higher than average (a beat)
    const now = Date.now();
    const isBeat = bassEnergy > 0.08 && bassEnergy > avgEnergy * this.beatDetectionThreshold &&
                   now - this.lastBeatTime > this.beatCooldownMs;
    
    if (isBeat) {
      this.lastBeatTime = now;
    }
    
    return isBeat;
  }
  
  /**
   * Get current audio analysis data
   * @returns {Object} - The current audio data
   */
  getAudioData() {
    return {
      frequencyData: this.frequencyData,
      timeData: this.timeData,
      energyBands: {
        bass: this.bass,
        mid: this.mid,
        treble: this.treble,
        bassAtt: this.bassAtt,
        midAtt: this.midAtt,
        trebleAtt: this.trebleAtt
      },
      isBeat: this.isBeat,
      isPlaying: this.isPlaying
    };
  }
  
  /**
   * Resume audio context (must be called after user interaction)
   */
  resume() {
    if (this.audioContext && this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }
  }
}

export default AudioAnalyzer;
