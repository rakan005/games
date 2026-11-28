/**
 * Procedural Web Audio synthesizer featuring:
 * - 4 distinct governorate soundtracks (Nahawand, Hijaz, Bayati with real quarter-tones, and Northern Folk/Ajam)
 * - Soft oud/nay/rababa-style envelopes + subtle darbouka percussion
 * - Vehicle engine, footsteps, horn, jump, star chime, discovery, and puzzle sounds
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicEnabled = true;
    this.engineOsc = null;
    this.engineGain = null;
    this.musicMasterGain = null;
    this.stepTimer = 0;

    this.currentThemeId = null;
    this.musicTimerId = null;
    this.beatIndex = 0;

    // Optional real audio tracks per level (e.g. /audio/amman.mp3 or user-selected local files)
    this.customTracks = {}; // { [levelId]: { url, title } }
    this.htmlAudio = new Audio();
    this.htmlAudio.loop = true;
    this.htmlAudio.volume = 0.45;
    this.playingCustom = false;
    this.currentAudioLevelId = null;
    this.htmlAudio.addEventListener("error", () => {
      if (this.currentAudioLevelId === this.currentThemeId) {
        // A missing or unsupported local track falls back to the built-in
        // governorate melody instead of leaving the level silent.
        this.playingCustom = false;
        this._syncMusicGain();
      }
    });

    this.themes = {
      amman: {
        title: "ألحان عمّان — مقام نهاوند",
        bpm: 102,
        wave: "triangle",
        cutoff: 1200,
        bassHz: 146.83, // D3
        // D4=293.66, E4=329.63, F4=349.23, G4=392, A4=440, Bb4=466.16, C5=523.25, D5=587.33
        melody: [
          293.66, 349.23, 440, 392, 349.23, 329.63, 293.66, 0,
          392, 440, 466.16, 440, 392, 349.23, 329.63, 0,
          293.66, 392, 440, 523.25, 466.16, 440, 392, 349.23,
          329.63, 349.23, 392, 349.23, 329.63, 293.66, 293.66, 0,
        ],
        drums: [1, 0, 2, 0, 1, 2, 0, 2],
      },
      petra: {
        title: "سحر البتراء — مقام حجاز",
        bpm: 88,
        wave: "sine",
        cutoff: 950,
        bassHz: 146.83, // D3
        // Hijaz on D: D4=293.66, Eb4=311.13, F#4=369.99, G4=392, A4=440, Bb4=466.16, C5=523.25
        melody: [
          293.66, 0, 311.13, 369.99, 392, 0, 369.99, 311.13,
          293.66, 369.99, 392, 440, 0, 466.16, 440, 392,
          440, 392, 369.99, 311.13, 293.66, 0, 369.99, 311.13,
          293.66, 0, 311.13, 293.66, 293.66, 0, 0, 0,
        ],
        drums: [1, 0, 0, 2, 1, 0, 2, 0],
      },
      wadirum: {
        title: "هجن وادي رم — مقام بياتي بدوي",
        bpm: 116,
        wave: "triangle",
        cutoff: 1350,
        bassHz: 146.83, // D3
        // Bayati on D with authentic quarter-tone E half-flat (~320.2 Hz)
        melody: [
          293.66, 320.2, 349.23, 392, 349.23, 320.2, 293.66, 349.23,
          392, 440, 392, 349.23, 320.2, 293.66, 0, 293.66,
          440, 466.16, 440, 392, 349.23, 392, 349.23, 320.2,
          293.66, 320.2, 349.23, 320.2, 293.66, 0, 293.66, 0,
        ],
        drums: [1, 2, 1, 0, 1, 2, 2, 0],
      },
      north: {
        title: "دبكة عجلون والشمال — مقام عجم",
        bpm: 124,
        wave: "triangle",
        cutoff: 1550,
        bassHz: 130.81, // C3
        // Bright joyful northern folk melody in C Ajam: C4=261.63, D4=293.66, E4=329.63, F4=349.23, G4=392, A4=440, C5=523.25
        melody: [
          261.63, 329.63, 392, 392, 440, 392, 349.23, 329.63,
          293.66, 349.23, 392, 349.23, 329.63, 293.66, 261.63, 0,
          392, 440, 523.25, 440, 392, 349.23, 329.63, 392,
          349.23, 329.63, 293.66, 329.63, 261.63, 0, 261.63, 0,
        ],
        drums: [1, 2, 2, 1, 2, 0, 1, 2],
      },
    };
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();

    // Music master bus
    this.musicMasterGain = this.ctx.createGain();
    this.musicMasterGain.gain.value = this.muted || !this.musicEnabled || this.playingCustom ? 0 : 0.75;
    this.musicMasterGain.connect(this.ctx.destination);

    // Subtle engine hum
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = "triangle";
    this.engineOsc.frequency.value = 52;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 180;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();

    if (this.currentThemeId && !this.musicTimerId) {
      this._startMusicLoop();
    }
  }

  setMuted(mute) {
    this.muted = mute;
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
    this._syncMusicGain();
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = enabled;
    this._syncMusicGain();
    return this.musicEnabled;
  }

  _syncMusicGain() {
    if (this.musicMasterGain && this.ctx) {
      const target = this.muted || !this.musicEnabled || this.playingCustom ? 0 : 0.75;
      this.musicMasterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
    }
    if (this.playingCustom) {
      if (this.muted || !this.musicEnabled) {
        this.htmlAudio.pause();
      } else {
        this.htmlAudio.play().catch(() => {
          if (this.currentAudioLevelId === this.currentThemeId && this.playingCustom) {
            this.playingCustom = false;
            this._syncMusicGain();
          }
        });
      }
    }
  }

  setCustomTrack(levelId, fileOrUrl, title) {
    this.customTracks[levelId] = { url: fileOrUrl, title };
    if (this.currentThemeId === levelId) {
      this._activateTrackForLevel(levelId);
    }
    return title;
  }

  _activateTrackForLevel(levelId) {
    const custom = this.customTracks[levelId];
    const audioUrl = custom?.url || `${import.meta.env.BASE_URL}audio/${levelId}.mp3`;
    this.currentAudioLevelId = levelId;
    this.playingCustom = true;
    this.htmlAudio.src = audioUrl;
    // Start the file request directly during level entry (the user's click),
    // so browser autoplay rules do not reject a later HEAD-then-play request.
    this._syncMusicGain();
    return custom?.title || this.themes[levelId]?.title || null;
  }

  setLevelMusic(levelId) {
    if (!this.themes[levelId]) return null;
    const changed = this.currentThemeId !== levelId;
    this.currentThemeId = levelId;
    if (changed) {
      this.beatIndex = 0;
      if (this.ctx) {
        this._stopMusicLoop();
        this._startMusicLoop();
      }
    }
    // Re-activate on each entry, including the first user-initiated start of
    // the default level, after the silent title-screen setup.
    return this._activateTrackForLevel(levelId);
  }

  _stopMusicLoop() {
    if (this.musicTimerId) {
      clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
  }

  _startMusicLoop() {
    this._stopMusicLoop();
    const theme = this.themes[this.currentThemeId];
    if (!theme || !this.ctx) return;

    const stepMs = (60 / theme.bpm / 2) * 1000; // eighth-note pulse
    this.musicTimerId = setInterval(() => {
      if (!this.ctx || this.ctx.state !== "running" || this.muted || !this.musicEnabled) return;
      this._playMusicStep(theme);
    }, stepMs);
  }

  _playMusicStep(theme) {
    const now = this.ctx.currentTime;
    const stepDur = 60 / theme.bpm / 2;
    const noteHz = theme.melody[this.beatIndex % theme.melody.length];
    const drumType = theme.drums[this.beatIndex % theme.drums.length];

    // Warm plucked melody note
    if (noteHz > 0) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = theme.wave;
      osc.frequency.setValueAtTime(noteHz, now);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(theme.cutoff, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + stepDur * 1.4);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, now + stepDur * 1.45);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicMasterGain);
      osc.start(now);
      osc.stop(now + stepDur * 1.5);
    }

    // Soft drone bass on beat 0 & 4
    if (this.beatIndex % 4 === 0) {
      const bass = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      bass.type = "sine";
      bass.frequency.setValueAtTime(theme.bassHz, now);
      bGain.gain.setValueAtTime(0.001, now);
      bGain.gain.linearRampToValueAtTime(0.045, now + 0.04);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + stepDur * 3.6);
      bass.connect(bGain);
      bGain.connect(this.musicMasterGain);
      bass.start(now);
      bass.stop(now + stepDur * 3.7);
    }

    // Subtle darbouka percussion (1 = Dum, 2 = Tak)
    if (drumType === 1) {
      const dOsc = this.ctx.createOscillator();
      const dGain = this.ctx.createGain();
      dOsc.type = "sine";
      dOsc.frequency.setValueAtTime(115, now);
      dOsc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
      dGain.gain.setValueAtTime(0.055, now);
      dGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      dOsc.connect(dGain);
      dGain.connect(this.musicMasterGain);
      dOsc.start(now);
      dOsc.stop(now + 0.14);
    } else if (drumType === 2) {
      const tOsc = this.ctx.createOscillator();
      const tGain = this.ctx.createGain();
      tOsc.type = "triangle";
      tOsc.frequency.setValueAtTime(340, now);
      tOsc.frequency.exponentialRampToValueAtTime(160, now + 0.045);
      tGain.gain.setValueAtTime(0.022, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      tOsc.connect(tGain);
      tGain.connect(this.musicMasterGain);
      tOsc.start(now);
      tOsc.stop(now + 0.06);
    }

    this.beatIndex = (this.beatIndex + 1) % 32;
  }

  updateMovement(mode, speedRatio, dt) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    if (mode === "car") {
      const targetGain = 0.02 + Math.min(1, speedRatio) * 0.04;
      const targetFreq = 48 + Math.min(1, speedRatio) * 85;
      this.engineGain.gain.setTargetAtTime(targetGain, now, 0.08);
      this.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.08);
    } else {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      if (speedRatio > 0.15) {
        this.stepTimer += dt;
        if (this.stepTimer > 0.35) {
          this.stepTimer = 0;
          this.playFootstep();
        }
      }
    }
  }

  playFootstep() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(115 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.07);
    gain.gain.setValueAtTime(0.036, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playTone(freqs, duration = 0.28, type = "sine", volume = 0.08, step = 0.09) {
    this.init();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      const start = now + idx * step;
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    });
  }

  playHorn() {
    this.init();
    if (!this.ctx || this.muted) return;
    this.playTone([392, 493.88], 0.18, "triangle", 0.07, 0.12);
  }

  playJump() {
    this.init();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.14);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playStarCollect() {
    this.playTone([523.25, 659.25, 783.99, 1046.5], 0.25, "sine", 0.07, 0.055);
  }

  playDiscovery() {
    this.playTone([293.66, 311.13, 369.99, 440], 0.35, "triangle", 0.07);
  }

  playPuzzleSolved() {
    this.playTone([293.66, 369.99, 440, 587.33], 0.45, "triangle", 0.09);
  }

  playError() {
    this.playTone([220, 185], 0.25, "sawtooth", 0.04);
  }

  playToggleCar() {
    this.playTone([160, 210], 0.14, "sine", 0.06);
  }
}
