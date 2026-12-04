/**
 * AudioManager - Web Audio API procedural chiptune music and sound effects
 */

export class AudioManager {
  constructor(settings) {
    this.settings = settings;
    this.audioContext = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.initialized = false;
    this.suspended = false;

    // Music state
    this.currentMusic = null;
    this.musicTimer = null;
    this.musicPatterns = {};
    this.musicScheduleAhead = 0.1; // Schedule 100ms ahead

    // Sound effect pool
    this.sfxPool = new Map();

    // Volume settings (0-1)
    this.masterVolume = 0.7;
    this.musicVolume = 0.5;
    this.sfxVolume = 0.7;

    // Chiptune waveforms
    this.waveforms = {
      square: this.createSquareWave.bind(this),
      sawtooth: this.createSawtoothWave.bind(this),
      triangle: this.createTriangleWave.bind(this),
      noise: this.createNoise.bind(this),
      pulse: this.createPulseWave.bind(this)
    };
  }

  async init() {
    try {
      // Create audio context
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();

      // Create gain nodes
      this.masterGain = this.audioContext.createGain();
      this.musicGain = this.audioContext.createGain();
      this.sfxGain = this.audioContext.createGain();

      // Connect: music/sfx -> master -> destination
      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.audioContext.destination);

      // Load volumes from settings
      this.masterVolume = this.settings.get('masterVolume', 0.7);
      this.musicVolume = this.settings.get('musicVolume', 0.5);
      this.sfxVolume = this.settings.get('sfxVolume', 0.7);

      this.updateVolumes();

      // Resume if suspended (browser autoplay policy)
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }

      // Pre-generate common sound effects
      this.generateCommonSFX();

      this.initialized = true;
      console.info('AudioManager initialized');

    } catch (error) {
      console.error('Failed to initialize AudioManager:', error);
      this.initialized = false;
    }
  }

  updateVolumes() {
    if (!this.masterGain) {return;}
    this.masterGain.gain.value = this.masterVolume;
    this.musicGain.gain.value = this.musicVolume;
    this.sfxGain.gain.value = this.sfxVolume;
  }

  setMasterVolume(volume) {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    this.settings.set('masterVolume', this.masterVolume);
    this.updateVolumes();
  }

  setMusicVolume(volume) {
    this.musicVolume = Math.max(0, Math.min(1, volume));
    this.settings.set('musicVolume', this.musicVolume);
    this.updateVolumes();
  }

  setSFXVolume(volume) {
    this.sfxVolume = Math.max(0, Math.min(1, volume));
    this.settings.set('sfxVolume', this.sfxVolume);
    this.updateVolumes();
  }

  // ========================================================================
  // Music System - Procedural Chiptune Generation
  // ========================================================================

  playMusic(trackName, options = {}) {
    if (!this.initialized) {return;}

    this.stopMusic();

    const track = this.getMusicTrack(trackName);
    if (!track) {
      console.warn(`Music track not found: ${trackName}`);
      return;
    }

    this.currentMusic = {
      track,
      options: { loop: true, bpm: 120, ...options },
      startTime: this.audioContext.currentTime,
      nextNoteTime: this.audioContext.currentTime
    };

    // Schedule first notes
    this.scheduleMusic();

    // Set up scheduling interval
    this.musicTimer = setInterval(() => this.scheduleMusic(), this.musicScheduleAhead * 1000);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.currentMusic = null;
  }

  pauseMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  resumeMusic() {
    if (this.currentMusic && !this.musicTimer) {
      this.currentMusic.nextNoteTime = this.audioContext.currentTime + this.musicScheduleAhead;
      this.musicTimer = setInterval(() => this.scheduleMusic(), this.musicScheduleAhead * 1000);
    }
  }

  scheduleMusic() {
    if (!this.currentMusic) {return;}

    const { track, options, nextNoteTime } = this.currentMusic;
    const now = this.audioContext.currentTime;
    const scheduleUntil = now + this.musicScheduleAhead * 2;

    let time = nextNoteTime;
    const secondsPerBeat = 60 / options.bpm;

    while (time < scheduleUntil) {
      // Check which patterns should play at this time
      for (const [, channel] of Object.entries(track.channels)) {
        if (!channel.muted) {
          this.scheduleChannel(channel, time, secondsPerBeat, options);
        }
      }

      time += secondsPerBeat / track.subdivisions; // Move to next subdivision
    }

    this.currentMusic.nextNoteTime = time;
  }

  scheduleChannel(channel, time, secondsPerBeat, _options) {
    const pattern = channel.pattern;
    if (!pattern || pattern.length === 0) {return;}

    // Calculate pattern position
    const track = this.currentMusic.track;
    const patternIndex = Math.floor((time - this.currentMusic.startTime) / secondsPerBeat * track.subdivisions) % pattern.length;
    const note = pattern[patternIndex];

    if (note && note.frequency > 0) {
      this.playNote({
        frequency: note.frequency,
        duration: note.duration || secondsPerBeat * 0.8,
        waveform: channel.waveform || 'square',
        volume: (channel.volume || 1) * (note.velocity || 1),
        time: time,
        gain: this.musicGain,
        envelope: channel.envelope,
        effects: channel.effects
      });
    }
  }

  playNote({ frequency, duration, waveform, volume, time, gain, envelope, effects }) {
    if (!this.initialized) {return;}

    const osc = this.audioContext.createOscillator();
    const noteGain = this.audioContext.createGain();

    // Set waveform
    if (this.waveforms[waveform]) {
      this.waveforms[waveform](osc, frequency);
    } else {
      osc.type = waveform;
      osc.frequency.value = frequency;
    }

    // Apply envelope
    const env = envelope || { attack: 0.01, decay: 0.1, sustain: 0.3, release: 0.1 };
    const peakVolume = volume * 0.3; // Chiptunes are quieter

    noteGain.gain.setValueAtTime(0, time);
    noteGain.gain.linearRampToValueAtTime(peakVolume, time + env.attack);
    noteGain.gain.linearRampToValueAtTime(peakVolume * env.sustain, time + env.attack + env.decay);
    noteGain.gain.linearRampToValueAtTime(0, time + duration);

    // Apply effects
    if (effects) {
      if (effects.vibrato) {
        const vibratoOsc = this.audioContext.createOscillator();
        const vibratoGain = this.audioContext.createGain();
        vibratoOsc.type = 'sine';
        vibratoOsc.frequency.value = effects.vibrato.rate || 5;
        vibratoGain.gain.value = effects.vibrato.depth || 10;
        vibratoOsc.connect(vibratoGain).connect(osc.frequency);
        vibratoOsc.start(time);
        vibratoOsc.stop(time + duration);
      }
      // effects.arp handled at pattern level
    }

    osc.connect(noteGain).connect(gain);
    osc.start(time);
    osc.stop(time + duration);
  }

  // Waveform creators for authentic chiptune sound
  createSquareWave(osc, frequency) {
    const real = new Float32Array([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const imag = new Float32Array(16);
    const wave = this.audioContext.createPeriodicWave(real, imag);
    osc.setPeriodicWave(wave);
    osc.frequency.value = frequency;
  }

  createSawtoothWave(osc, frequency) {
    const real = new Float32Array(16);
    const imag = new Float32Array(16);
    for (let _n = 1; _n < 16; _n++) {
      imag[_n] = 1 / _n;
    }
    const wave = this.audioContext.createPeriodicWave(real, imag);
    osc.setPeriodicWave(wave);
    osc.frequency.value = frequency;
  }

  createTriangleWave(osc, frequency) {
    const real = new Float32Array(16);
    const imag = new Float32Array(16);
    for (let _n = 1; _n < 16; _n += 2) {
      imag[_n] = (_n % 4 === 1 ? 1 : -1) / (_n * _n);
    }
    const wave = this.audioContext.createPeriodicWave(real, imag);
    osc.setPeriodicWave(wave);
    osc.frequency.value = frequency;
  }

  createNoise(_osc, _frequency) {
    // White noise using buffer source
    const bufferSize = this.audioContext.sampleRate;
    const buffer = this.audioContext.createBuffer(1, bufferSize, this.audioContext.sampleRate);
    const data = buffer.getChannelData(0);
    for (let _i = 0; _i < bufferSize; _i++) {
      data[_i] = Math.random() * 2 - 1;
    }
    const source = this.audioContext.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    // Note: noise doesn't use frequency in traditional sense
    return source;
  }

  createPulseWave(osc, frequency, dutyCycle = 0.5) {
    const real = new Float32Array(16);
    const imag = new Float32Array(16);
    for (let _n = 1; _n < 16; _n++) {
      imag[_n] = Math.sin(_n * Math.PI * dutyCycle) / _n;
    }
    const wave = this.audioContext.createPeriodicWave(real, imag);
    osc.setPeriodicWave(wave);
    osc.frequency.value = frequency;
  }

  // ========================================================================
  // Music Track Definitions
  // ========================================================================

  getMusicTrack(name) {
    if (this.musicPatterns[name]) {return this.musicPatterns[name];}

    const tracks = {
      menu: this.createMenuMusic(),
      game: this.createGameMusic(),
      chiptune1: this.createChiptune1(),
      chiptune2: this.createChiptune2(),
      boss: this.createBossMusic(),
      victory: this.createVictoryMusic(),
      gameover: this.createGameOverMusic()
    };

    this.musicPatterns[name] = tracks[name];
    return tracks[name];
  }

  createMenuMusic() {
    // Calm, looping menu theme
    return {
      subdivisions: 4,
      channels: {
        lead: {
          waveform: 'square',
          volume: 0.6,
          envelope: { attack: 0.02, decay: 0.1, sustain: 0.4, release: 0.2 },
          pattern: this.generatePattern([
            { note: 'C4', dur: 1 }, { note: 'E4', dur: 1 }, { note: 'G4', dur: 1 }, { note: 'C5', dur: 1 },
            { note: 'G4', dur: 1 }, { note: 'E4', dur: 1 }, { note: 'C4', dur: 1 }, { note: 'REST', dur: 1 },
            { note: 'F3', dur: 1 }, { note: 'A3', dur: 1 }, { note: 'C4', dur: 1 }, { note: 'F4', dur: 1 },
            { note: 'C4', dur: 1 }, { note: 'A3', dur: 1 }, { note: 'F3', dur: 1 }, { note: 'REST', dur: 1 }
          ])
        },
        bass: {
          waveform: 'triangle',
          volume: 0.4,
          envelope: { attack: 0.01, decay: 0.05, sustain: 0.6, release: 0.1 },
          pattern: this.generatePattern([
            { note: 'C2', dur: 2 }, { note: 'REST', dur: 2 },
            { note: 'F1', dur: 2 }, { note: 'REST', dur: 2 },
            { note: 'G1', dur: 2 }, { note: 'REST', dur: 2 },
            { note: 'C2', dur: 2 }, { note: 'REST', dur: 2 }
          ])
        },
        arp: {
          waveform: 'pulse',
          volume: 0.2,
          envelope: { attack: 0.005, decay: 0.05, sustain: 0.1, release: 0.05 },
          pattern: this.generatePattern([
            { note: 'C5', dur: 0.5 }, { note: 'E5', dur: 0.5 }, { note: 'G5', dur: 0.5 }, { note: 'C6', dur: 0.5 },
            { note: 'G5', dur: 0.5 }, { note: 'E5', dur: 0.5 }, { note: 'C5', dur: 0.5 }, { note: 'REST', dur: 0.5 }
          ])
        }
      }
    };
  }

  createGameMusic() {
    // Upbeat gameplay music
    return {
      subdivisions: 4,
      channels: {
        lead: {
          waveform: 'square',
          volume: 0.5,
          envelope: { attack: 0.01, decay: 0.05, sustain: 0.3, release: 0.1 },
          pattern: this.generatePattern([
            { note: 'C4', dur: 0.5 }, { note: 'D4', dur: 0.5 }, { note: 'E4', dur: 0.5 }, { note: 'F4', dur: 0.5 },
            { note: 'G4', dur: 0.5 }, { note: 'A4', dur: 0.5 }, { note: 'B4', dur: 0.5 }, { note: 'C5', dur: 0.5 },
            { note: 'G4', dur: 0.5 }, { note: 'E4', dur: 0.5 }, { note: 'C4', dur: 0.5 }, { note: 'REST', dur: 0.5 },
            { note: 'E4', dur: 0.5 }, { note: 'G4', dur: 0.5 }, { note: 'C5', dur: 0.5 }, { note: 'REST', dur: 0.5 }
          ])
        },
        bass: {
          waveform: 'sawtooth',
          volume: 0.4,
          envelope: { attack: 0.01, decay: 0.1, sustain: 0.5, release: 0.1 },
          pattern: this.generatePattern([
            { note: 'C2', dur: 1 }, { note: 'C2', dur: 1 }, { note: 'G1', dur: 1 }, { note: 'G1', dur: 1 },
            { note: 'F1', dur: 1 }, { note: 'F1', dur: 1 }, { note: 'G1', dur: 1 }, { note: 'G1', dur: 1 }
          ])
        },
        drums: {
          waveform: 'noise',
          volume: 0.3,
          envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.05 },
          pattern: this.generatePattern([
            { note: 'KICK', dur: 1 }, { note: 'REST', dur: 0.5 }, { note: 'SNARE', dur: 0.5 }, { note: 'REST', dur: 0.5 },
            { note: 'KICK', dur: 1 }, { note: 'KICK', dur: 0.5 }, { note: 'SNARE', dur: 0.5 }, { note: 'REST', dur: 0.5 }
          ])
        }
      }
    };
  }

  createChiptune1() {
    // Classic 8-bit style
    return {
      subdivisions: 8,
      channels: {
        pulse1: {
          waveform: 'pulse',
          volume: 0.5,
          envelope: { attack: 0.005, decay: 0.05, sustain: 0.2, release: 0.05 },
          pattern: this.generatePattern([
            'C4', 'REST', 'E4', 'REST', 'G4', 'REST', 'C5', 'REST',
            'G4', 'REST', 'E4', 'REST', 'C4', 'REST', 'REST', 'REST',
            'F3', 'REST', 'A3', 'REST', 'C4', 'REST', 'F4', 'REST',
            'C4', 'REST', 'A3', 'REST', 'F3', 'REST', 'REST', 'REST'
          ].map((n) => ({ note: n, dur: 0.5 })))
        },
        pulse2: {
          waveform: 'pulse',
          volume: 0.3,
          envelope: { attack: 0.005, decay: 0.03, sustain: 0.1, release: 0.03 },
          pattern: this.generatePattern([
            'C5', 'REST', 'C5', 'REST', 'C5', 'REST', 'C5', 'REST',
            'A4', 'REST', 'A4', 'REST', 'A4', 'REST', 'A4', 'REST',
            'F4', 'REST', 'F4', 'REST', 'F4', 'REST', 'F4', 'REST',
            'G4', 'REST', 'G4', 'REST', 'G4', 'REST', 'G4', 'REST'
          ].map((n) => ({ note: n, dur: 0.25 })))
        },
        triangle: {
          waveform: 'triangle',
          volume: 0.4,
          envelope: { attack: 0.02, decay: 0.1, sustain: 0.4, release: 0.1 },
          pattern: this.generatePattern([
            'C2', 'REST', 'REST', 'REST', 'G1', 'REST', 'REST', 'REST',
            'F1', 'REST', 'REST', 'REST', 'G1', 'REST', 'REST', 'REST'
          ].map((n) => ({ note: n, dur: 1 })))
        },
        noise: {
          waveform: 'noise',
          volume: 0.2,
          envelope: { attack: 0.001, decay: 0.03, sustain: 0, release: 0.02 },
          pattern: this.generatePattern([
            'KICK', 'REST', 'REST', 'REST', 'SNARE', 'REST', 'REST', 'REST',
            'KICK', 'KICK', 'REST', 'REST', 'SNARE', 'REST', 'REST', 'REST'
          ].map((n) => ({ note: n, dur: 0.5 })))
        }
      }
    };
  }

  createChiptune2() {
    // More melodic chiptune
    return {
      subdivisions: 4,
      channels: {
        lead: {
          waveform: 'square',
          volume: 0.5,
          envelope: { attack: 0.01, decay: 0.05, sustain: 0.3, release: 0.15 },
          effects: { vibrato: { rate: 6, depth: 5 } },
          pattern: this.generatePattern([
            { note: 'E4', dur: 1 }, { note: 'D4', dur: 0.5 }, { note: 'C4', dur: 0.5 }, { note: 'D4', dur: 1 },
            { note: 'E4', dur: 1 }, { note: 'E4', dur: 1 }, { note: 'E4', dur: 0.5 }, { note: 'REST', dur: 0.5 },
            { note: 'D4', dur: 1 }, { note: 'D4', dur: 1 }, { note: 'D4', dur: 0.5 }, { note: 'REST', dur: 0.5 },
            { note: 'E4', dur: 1 }, { note: 'G4', dur: 1 }, { note: 'G4', dur: 0.5 }, { note: 'REST', dur: 0.5 }
          ])
        },
        harmony: {
          waveform: 'triangle',
          volume: 0.3,
          envelope: { attack: 0.02, decay: 0.1, sustain: 0.4, release: 0.2 },
          pattern: this.generatePattern([
            { note: 'C3', dur: 2 }, { note: 'REST', dur: 2 },
            { note: 'A2', dur: 2 }, { note: 'REST', dur: 2 },
            { note: 'F2', dur: 2 }, { note: 'REST', dur: 2 },
            { note: 'G2', dur: 2 }, { note: 'REST', dur: 2 }
          ])
        },
        bass: {
          waveform: 'sawtooth',
          volume: 0.35,
          envelope: { attack: 0.01, decay: 0.05, sustain: 0.5, release: 0.1 },
          pattern: this.generatePattern([
            { note: 'E1', dur: 0.5 }, { note: 'E1', dur: 0.5 }, { note: 'E1', dur: 0.5 }, { note: 'E1', dur: 0.5 },
            { note: 'B0', dur: 0.5 }, { note: 'B0', dur: 0.5 }, { note: 'B0', dur: 0.5 }, { note: 'B0', dur: 0.5 },
            { note: 'A0', dur: 0.5 }, { note: 'A0', dur: 0.5 }, { note: 'A0', dur: 0.5 }, { note: 'A0', dur: 0.5 },
            { note: 'B0', dur: 0.5 }, { note: 'B0', dur: 0.5 }, { note: 'B0', dur: 0.5 }, { note: 'B0', dur: 0.5 }
          ])
        }
      }
    };
  }

  createBossMusic() {
    // Intense, fast-paced
    return {
      subdivisions: 8,
      channels: {
        lead: {
          waveform: 'sawtooth',
          volume: 0.6,
          envelope: { attack: 0.005, decay: 0.03, sustain: 0.3, release: 0.05 },
          effects: { vibrato: { rate: 10, depth: 15 } },
          pattern: this.generatePattern([
            'E4', 'F4', 'E4', 'D4', 'C4', 'D4', 'E4', 'REST',
            'E4', 'F4', 'E4', 'D4', 'C4', 'B3', 'C4', 'REST',
            'D4', 'E4', 'F4', 'G4', 'F4', 'E4', 'D4', 'C4',
            'B3', 'C4', 'D4', 'E4', 'F4', 'E4', 'D4', 'C4'
          ].map((n, i) => ({ note: n, dur: 0.25 })))
        },
        bass: {
          waveform: 'square',
          volume: 0.5,
          envelope: { attack: 0.005, decay: 0.02, sustain: 0.4, release: 0.03 },
          pattern: this.generatePattern([
            'E1', 'E1', 'E1', 'E1', 'E1', 'E1', 'E1', 'E1',
            'B0', 'B0', 'B0', 'B0', 'B0', 'B0', 'B0', 'B0'
          ].map((n, i) => ({ note: n, dur: 0.25 })))
        },
        drums: {
          waveform: 'noise',
          volume: 0.4,
          envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.03 },
          pattern: this.generatePattern([
            'KICK', 'REST', 'KICK', 'REST', 'SNARE', 'REST', 'KICK', 'REST',
            'KICK', 'KICK', 'SNARE', 'REST', 'KICK', 'REST', 'KICK', 'REST'
          ].map((n, i) => ({ note: n, dur: 0.25 })))
        }
      }
    };
  }

  createVictoryMusic() {
    return {
      subdivisions: 4,
      channels: {
        lead: {
          waveform: 'square',
          volume: 0.6,
          envelope: { attack: 0.02, decay: 0.1, sustain: 0.4, release: 0.5 },
          pattern: this.generatePattern([
            { note: 'C4', dur: 0.5 }, { note: 'E4', dur: 0.5 }, { note: 'G4', dur: 0.5 }, { note: 'C5', dur: 1 },
            { note: 'G4', dur: 0.5 }, { note: 'E5', dur: 0.5 }, { note: 'G5', dur: 0.5 }, { note: 'C6', dur: 2 }
          ])
        },
        harmony: {
          waveform: 'triangle',
          volume: 0.4,
          envelope: { attack: 0.05, decay: 0.2, sustain: 0.5, release: 1 },
          pattern: this.generatePattern([
            { note: 'C3', dur: 2 }, { note: 'F3', dur: 2 },
            { note: 'G3', dur: 2 }, { note: 'C4', dur: 2 }
          ])
        }
      }
    };
  }

  createGameOverMusic() {
    return {
      subdivisions: 4,
      channels: {
        lead: {
          waveform: 'sawtooth',
          volume: 0.5,
          envelope: { attack: 0.05, decay: 0.2, sustain: 0.3, release: 1 },
          pattern: this.generatePattern([
            { note: 'C4', dur: 1 }, { note: 'B3', dur: 1 }, { note: 'A3', dur: 1 }, { note: 'G3', dur: 1 },
            { note: 'F3', dur: 1 }, { note: 'E3', dur: 1 }, { note: 'D3', dur: 1 }, { note: 'C3', dur: 2 }
          ])
        },
        bass: {
          waveform: 'triangle',
          volume: 0.3,
          envelope: { attack: 0.1, decay: 0.3, sustain: 0.2, release: 1 },
          pattern: this.generatePattern([
            { note: 'C1', dur: 4 }, { note: 'REST', dur: 4 }
          ])
        }
      }
    };
  }

  // Helper to generate pattern from note array
  generatePattern(notes) {
    return notes.map(n => {
      if (typeof n === 'string') {
        return { note: n, frequency: n === 'REST' ? 0 : this.noteToFrequency(n), duration: 1, velocity: 1 };
      }
      return {
        note: n.note,
        frequency: n.note === 'REST' ? 0 : this.noteToFrequency(n.note),
        duration: n.dur || 1,
        velocity: n.velocity || 1
      };
    });
  }

  // Note name to frequency (A4 = 440Hz)
  noteToFrequency(note) {
    const noteMap = {
      'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3,
      'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8,
      'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11
    };

    // Parse note (e.g., "C4", "G#3")
    const match = note.match(/^([A-G][#b]?)(-?\d+)$/);
    if (!match) {return 440;}

    const noteName = match[1];
    const octave = parseInt(match[2]);

    const semitone = noteMap[noteName];
    if (semitone === undefined) {return 440;}

    // A4 = 440Hz, MIDI note 69
    const midiNote = (octave + 1) * 12 + semitone;
    return 440 * Math.pow(2, (midiNote - 69) / 12);
  }

  // ========================================================================
  // Sound Effects
  // ========================================================================

  generateCommonSFX() {
    // Jump
    this.sfxPool.set('jump', () => this.playSFX({
      frequency: 440, type: 'square', duration: 0.1,
      envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.05 },
      pitchSlide: { from: 880, to: 440, time: 0.1 }
    }));

    // Coin/collect
    this.sfxPool.set('coin', () => this.playSFX({
      frequency: 880, type: 'square', duration: 0.08,
      envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.03 },
      pitchSlide: { from: 660, to: 1320, time: 0.08 }
    }));

    // Explosion
    this.sfxPool.set('explosion', () => this.playSFX({
      frequency: 100, type: 'noise', duration: 0.5,
      envelope: { attack: 0.001, decay: 0.3, sustain: 0, release: 0.2 },
      filter: { type: 'lowpass', frequency: 500, Q: 2 }
    }));

    // Shoot
    this.sfxPool.set('shoot', () => this.playSFX({
      frequency: 660, type: 'square', duration: 0.05,
      envelope: { attack: 0.001, decay: 0.02, sustain: 0, release: 0.02 },
      pitchSlide: { from: 880, to: 440, time: 0.05 }
    }));

    // Hit/hurt
    this.sfxPool.set('hit', () => this.playSFX({
      frequency: 220, type: 'sawtooth', duration: 0.15,
      envelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.05 },
      pitchSlide: { from: 330, to: 110, time: 0.15 }
    }));

    // Powerup
    this.sfxPool.set('powerup', () => this.playSFX({
      frequency: 523, type: 'square', duration: 0.3,
      envelope: { attack: 0.01, decay: 0.1, sustain: 0.2, release: 0.1 },
      pitchSlide: { from: 523, to: 1046, time: 0.3 }
    }));

    // Menu select
    this.sfxPool.set('select', () => this.playSFX({
      frequency: 660, type: 'triangle', duration: 0.05,
      envelope: { attack: 0.001, decay: 0.03, sustain: 0, release: 0.02 }
    }));

    // Menu confirm
    this.sfxPool.set('confirm', () => this.playSFX({
      frequency: 880, type: 'square', duration: 0.1,
      envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.05 },
      pitchSlide: { from: 660, to: 880, time: 0.1 }
    }));

    // Menu cancel/back
    this.sfxPool.set('cancel', () => this.playSFX({
      frequency: 330, type: 'sawtooth', duration: 0.1,
      envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.05 },
      pitchSlide: { from: 440, to: 220, time: 0.1 }
    }));

    // Level up
    this.sfxPool.set('levelup', () => this.playSFXSequence([
      { frequency: 523, duration: 0.1, type: 'square' },
      { frequency: 659, duration: 0.1, type: 'square', delay: 0.05 },
      { frequency: 784, duration: 0.1, type: 'square', delay: 0.1 },
      { frequency: 1047, duration: 0.2, type: 'square', delay: 0.15 }
    ]));

    // Error/buzz
    this.sfxPool.set('error', () => this.playSFX({
      frequency: 110, type: 'sawtooth', duration: 0.3,
      envelope: { attack: 0.001, decay: 0.2, sustain: 0, release: 0.1 }
    }));
  }

  playSFXByName(name) {
    if (!this.initialized || this.sfxVolume === 0) {return;}

    const sfx = this.sfxPool.get(name);
    if (sfx) {
      sfx();
    } else {
      console.warn(`SFX not found: ${name}`);
    }
  }

  playSFXSequence(notes) {
    if (!this.initialized) {return;}

    const now = this.audioContext.currentTime;
    notes.forEach(note => {
      const time = now + (note.delay || 0);
      this.playNote({
        frequency: note.frequency,
        duration: note.duration,
        waveform: note.type || 'square',
        volume: this.sfxVolume * 0.3,
        time: time,
        gain: this.sfxGain,
        envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.05 }
      });
    });
  }

  playSFX(options) {
    if (!this.initialized) {return;}

    const {
      frequency = 440,
      type = 'square',
      duration = 0.1,
      envelope = { attack: 0.001, decay: 0.05, sustain: 0, release: 0.05 },
      pitchSlide,
      filter
    } = options;

    const now = this.audioContext.currentTime;

    if (type === 'noise') {
      this.playNoiseSFX(duration, envelope, filter);
      return;
    }

    const osc = this.audioContext.createOscillator();
    const gain = this.audioContext.createGain();

    // Set waveform
    if (this.waveforms[type]) {
      this.waveforms[type](osc, frequency);
    } else {
      osc.type = type;
      osc.frequency.value = frequency;
    }

    // Pitch slide
    if (pitchSlide) {
      osc.frequency.setValueAtTime(pitchSlide.from, now);
      osc.frequency.exponentialRampToValueAtTime(pitchSlide.to, now + pitchSlide.time);
    }

    // Filter
    let filterNode = null;
    if (filter) {
      filterNode = this.audioContext.createBiquadFilter();
      filterNode.type = filter.type || 'lowpass';
      filterNode.frequency.value = filter.frequency || 1000;
      filterNode.Q.value = filter.Q || 1;
      osc.connect(filterNode).connect(gain).connect(this.sfxGain);
    } else {
      osc.connect(gain).connect(this.sfxGain);
    }

    // Envelope
    const peakVolume = this.sfxVolume * 0.3;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(peakVolume, now + envelope.attack);
    gain.gain.linearRampToValueAtTime(peakVolume * envelope.sustain, now + envelope.attack + envelope.decay);
    gain.gain.linearRampToValueAtTime(0, now + duration);

    osc.start(now);
    osc.stop(now + duration);
  }

  playNoiseSFX(duration, envelope, filter) {
    const now = this.audioContext.currentTime;
    const bufferSize = this.audioContext.sampleRate * duration;
    const buffer = this.audioContext.createBuffer(1, bufferSize, this.audioContext.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
    }

    const source = this.audioContext.createBufferSource();
    source.buffer = buffer;
    const gain = this.audioContext.createGain();

    const output = gain;
    if (filter) {
      const filterNode = this.audioContext.createBiquadFilter();
      filterNode.type = filter.type || 'lowpass';
      filterNode.frequency.value = filter.frequency || 1000;
      filterNode.Q.value = filter.Q || 1;
      source.connect(filterNode).connect(gain).connect(this.sfxGain);
    } else {
      source.connect(gain).connect(this.sfxGain);
    }

    const peakVolume = this.sfxVolume * 0.2;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(peakVolume, now + envelope.attack);
    gain.gain.linearRampToValueAtTime(peakVolume * envelope.sustain, now + envelope.attack + envelope.decay);
    gain.gain.linearRampToValueAtTime(0, now + duration);

    source.start(now);
  }

  // ========================================================================
  // Update & Lifecycle
  // ========================================================================

  update(dt) {
    // Could be used for dynamic music adaptation
  }

  suspend() {
    if (this.audioContext && this.audioContext.state === 'running') {
      this.suspended = true;
      this.audioContext.suspend();
    }
  }

  resume() {
    if (this.audioContext && this.suspended) {
      this.audioContext.resume();
      this.suspended = false;
    }
  }

  destroy() {
    this.stopMusic();
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
    this.initialized = false;
  }
}