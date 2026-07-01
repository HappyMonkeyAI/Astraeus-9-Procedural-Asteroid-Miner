class SoundManager {
  constructor() {
    this.musicOn = localStorage.getItem('asteroid_music_on') === 'true';
    this.sfxOn = localStorage.getItem('asteroid_sfx_on') !== 'false'; // Default to true

    this.audioCtx = null;
    this.music = null;
    
    // Create background music HTML5 Audio element
    this.music = new Audio('/music.mp3');
    this.music.loop = true;
    this.music.volume = 0.4; // A comfortable background volume
    
    // If music was previously enabled, it will start playing on first interaction
    // to bypass browser autoplay policies.
  }

  /**
   * Initializes the AudioContext if it hasn't been created yet.
   * Browsers require user interaction before playing audio.
   */
  initAudioContext() {
    if (!this.audioCtx) {
      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  /**
   * Called on first click or keydown in the game to resume audio and
   * play music if the user has it enabled.
   */
  handleFirstInteraction() {
    try {
      this.initAudioContext();
      if (this.musicOn && this.music.paused) {
        this.music.play().catch(err => {
          console.warn("Autoplay block on first interaction:", err);
        });
      }
    } catch (e) {
      console.error("Failed to initialize audio on first interaction:", e);
    }
  }

  toggleMusic() {
    this.initAudioContext();
    this.musicOn = !this.musicOn;
    localStorage.setItem('asteroid_music_on', this.musicOn);
    
    if (this.musicOn) {
      this.music.play().catch(err => {
        console.warn("Autoplay blocked music play:", err);
      });
    } else {
      this.music.pause();
    }
    return this.musicOn;
  }

  toggleSFX() {
    this.initAudioContext();
    this.sfxOn = !this.sfxOn;
    localStorage.setItem('asteroid_sfx_on', this.sfxOn);
    return this.sfxOn;
  }

  // --- SYNTHESIZED SOUND EFFECTS ---

  /**
   * Short click sound for UI panels and header collapse toggles.
   */
  playClick() {
    if (!this.sfxOn) return;
    this.initAudioContext();
    const ctx = this.audioCtx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1000, now);
    osc.frequency.exponentialRampToValueAtTime(600, now + 0.04);
    
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04); // 40ms decay
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.start(now);
    osc.stop(now + 0.04);
  }

  /**
   * Confirms building placement or successful selections.
   * A rising high-pitched cyberpunk chime.
   */
  playConfirm() {
    if (!this.sfxOn) return;
    this.initAudioContext();
    const ctx = this.audioCtx;
    const now = ctx.currentTime;
    
    const playNote = (freq, startOffset, duration) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      
      gain.gain.setValueAtTime(0.08, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration);
    };

    playNote(523.25, 0, 0.1); // C5
    playNote(659.25, 0.08, 0.15); // E5
    playNote(783.99, 0.16, 0.25); // G5
  }

  /**
   * Warning or error sound (e.g., insufficient He3 resources).
   * A classic retro low buzz/warning beep.
   */
  playWarning() {
    if (!this.sfxOn) return;
    this.initAudioContext();
    const ctx = this.audioCtx;
    const now = ctx.currentTime;
    
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.setValueAtTime(140, now + 0.12);
    
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, now);
    
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3); // 300ms total buzz
    
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    
    osc.start(now);
    osc.stop(now + 0.3);
  }

  /**
   * Movement order sound for spider drones.
   * Telemetry chirps and digital data bursts.
   */
  playMoveCommand() {
    if (!this.sfxOn) return;
    this.initAudioContext();
    const ctx = this.audioCtx;
    const now = ctx.currentTime;

    // Two rapid high-tech synthesized pings
    const playPing = (freq, startOffset, duration) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.5, now + startOffset + duration);
      
      gain.gain.setValueAtTime(0.06, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration);
    };

    playPing(440, 0, 0.06); // 60ms chirp
    playPing(660, 0.05, 0.08); // 80ms chirp
  }

  /**
   * Drone construction sound played when a fabricator finishes building a drone.
   * Welding sparks (white noise) followed by a booting chime.
   */
  playDroneBuild() {
    if (!this.sfxOn) return;
    this.initAudioContext();
    const ctx = this.audioCtx;
    const now = ctx.currentTime;
    
    // 1) Generate the noise buffer for the welding/steam spark effect
    const duration = 0.35; // 350ms of sparks
    const bufferSize = ctx.sampleRate * duration;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = buffer;
    
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1000, now);
    filter.frequency.exponentialRampToValueAtTime(300, now + duration);
    filter.Q.setValueAtTime(3.0, now);
    
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.03, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    
    noiseSource.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    
    noiseSource.start(now);
    noiseSource.stop(now + duration);
    
    // 2) Boot-up synthetic chime (starts halfway through the welding spark)
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const toneGain = ctx.createGain();
    
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(220, now + 0.15); // A3
    osc1.frequency.exponentialRampToValueAtTime(880, now + 0.55); // A5 (fast sweep up)
    
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(223, now + 0.15); // slightly detuned for thickness
    osc2.frequency.exponentialRampToValueAtTime(883, now + 0.55);
    
    toneGain.gain.setValueAtTime(0, now);
    toneGain.gain.setValueAtTime(0.06, now + 0.15);
    toneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    
    osc1.connect(toneGain);
    osc2.connect(toneGain);
    toneGain.connect(ctx.destination);
    
    osc1.start(now + 0.15);
    osc1.stop(now + 0.55);
    osc2.start(now + 0.15);
    osc2.stop(now + 0.55);
  }
}

const soundManager = new SoundManager();
export default soundManager;
