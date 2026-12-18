// Modern studio-grade procedural Web Audio API engine.
// Uses stereo convolver reverb, master dynamics compression, filtered noise transients,
// detuned warm pads, and glassy crystalline bell chimes (zero retro/8-bit harsh waves).

// D Lydian / Maj9 ascending frequency ratios for dreamy, uplifting combo progression
const LYDIAN_RATIOS = [
  1,
  9 / 8,
  5 / 4,
  45 / 32,
  3 / 2,
  27 / 16,
  15 / 8,
  2,
  9 / 4,
  5 / 2,
  3,
];

export class GameAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private musicTimer: number | null = null;
  private harpTimer: number | null = null;
  private musicStep = 0;
  private sfxEnabled = true;
  private musicEnabled = true;
  private unlocked = false;

  public setPreferences(sfxEnabled: boolean, musicEnabled: boolean): void {
    this.sfxEnabled = sfxEnabled;
    this.musicEnabled = musicEnabled;

    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(sfxEnabled ? 0.9 : 0, this.ctx.currentTime, 0.06);
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(musicEnabled ? 0.34 : 0, this.ctx.currentTime, 0.16);
    }

    if (musicEnabled && this.unlocked) {
      this.startMusicLoop();
    } else if (!musicEnabled) {
      this.stopMusicLoop();
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Master mastering chain: warm shelf -> gentle compressor -> master gain
      const lowWarm = ctx.createBiquadFilter();
      lowWarm.type = 'lowshelf';
      lowWarm.frequency.value = 180;
      lowWarm.gain.value = 2.5;

      const highSilk = ctx.createBiquadFilter();
      highSilk.type = 'lowpass';
      highSilk.frequency.value = 8800;
      highSilk.Q.value = 0.5;

      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 3.2;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.22;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = 0.88;

      lowWarm.connect(highSilk);
      highSilk.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);

      // Stereo lush hall impulse reverb (1.55s smooth low-CPU tail)
      this.reverbNode = ctx.createConvolver();
      this.reverbNode.buffer = this.createReverbImpulse(ctx, 1.55, 2.9);
      const reverbFilter = ctx.createBiquadFilter();
      reverbFilter.type = 'lowpass';
      reverbFilter.frequency.value = 4200;

      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.value = 0.55;
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(reverbFilter);
      reverbFilter.connect(lowWarm);

      // Dry buses
      this.sfxGain = ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 0.9 : 0;
      this.sfxGain.connect(lowWarm);

      this.musicGain = ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.34 : 0;
      this.musicGain.connect(lowWarm);

      // Pre-generate smooth noise buffer for airy whooshes and acoustic transients
      this.noiseBuffer = this.createNoiseBuffer(ctx, 2.0);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    if (!this.unlocked) {
      this.unlocked = true;
      if (this.musicEnabled) {
        this.startMusicLoop();
      }
    }
  }

  private createReverbImpulse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay) * (1 - Math.exp(-i / (rate * 0.015)));
        const white = Math.random() * 2 - 1;
        // One-pole smooth damping so tail sounds warm and velvety, never grainy
        prev = prev * 0.58 + white * 0.42;
        data[i] = prev * env * 0.65;
      }
    }
    return impulse;
  }

  private createNoiseBuffer(ctx: AudioContext, duration: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return buffer;
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null || !this.ctx || !this.musicGain || !this.reverbSend) return;

    // Warm cinematic sky chord progression (Dm9 -> Bbmaj7 -> C6/9 -> Asus4/Aadd9)
    const chords = [
      { bass: 73.42, pad: [146.83, 220.0, 261.63, 329.63, 392.0] },
      { bass: 58.27, pad: [116.54, 174.61, 220.0, 293.66, 349.23] },
      { bass: 65.41, pad: [130.81, 196.0, 246.94, 293.66, 329.63] },
      { bass: 55.0, pad: [110.0, 164.81, 220.0, 246.94, 329.63] },
    ];

    const triggerPad = () => {
      if (!this.ctx || !this.musicGain || !this.reverbSend || !this.musicEnabled) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const chord = chords[this.musicStep % chords.length];
      this.musicStep++;

      // Sub bass foundation
      const sub = ctx.createOscillator();
      const subEnv = ctx.createGain();
      const subFilt = ctx.createBiquadFilter();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(chord.bass, now);
      subFilt.type = 'lowpass';
      subFilt.frequency.setValueAtTime(160, now);
      subEnv.gain.setValueAtTime(0.0001, now);
      subEnv.gain.linearRampToValueAtTime(0.14, now + 0.9);
      subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 4.3);
      sub.connect(subFilt);
      subFilt.connect(subEnv);
      subEnv.connect(this.musicGain);
      sub.start(now);
      sub.stop(now + 4.5);

      // Stereo detuned silky pad voices
      chord.pad.forEach((freq, i) => {
        const oscA = ctx.createOscillator();
        const oscB = ctx.createOscillator();
        const filt = ctx.createBiquadFilter();
        const env = ctx.createGain();
        const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;

        oscA.type = 'sine';
        oscB.type = 'sine';
        oscA.frequency.setValueAtTime(freq, now);
        oscB.frequency.setValueAtTime(freq * 1.0028, now);
        oscA.detune.setValueAtTime((i - 2) * 3, now);
        oscB.detune.setValueAtTime((2 - i) * 3, now);

        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(420, now);
        filt.frequency.linearRampToValueAtTime(920, now + 1.8);
        filt.frequency.exponentialRampToValueAtTime(360, now + 4.3);

        const peak = 0.085 / chord.pad.length;
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(peak, now + 1.1);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 4.5);

        oscA.connect(filt);
        oscB.connect(filt);
        filt.connect(env);

        if (pan) {
          pan.pan.value = (i / (chord.pad.length - 1) - 0.5) * 1.1;
          env.connect(pan);
          pan.connect(this.musicGain!);
          pan.connect(this.reverbSend!);
        } else {
          env.connect(this.musicGain!);
          env.connect(this.reverbSend!);
        }

        oscA.start(now);
        oscB.start(now);
        oscA.stop(now + 4.7);
        oscB.stop(now + 4.7);
      });
    };

    const triggerDroplet = () => {
      if (!this.ctx || !this.musicGain || !this.reverbSend || !this.musicEnabled) return;
      if (Math.random() > 0.65) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
      const f = notes[Math.floor(Math.random() * notes.length)];

      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.035, now + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

      osc.connect(env);
      env.connect(this.musicGain);
      env.connect(this.reverbSend);
      osc.start(now);
      osc.stop(now + 1.45);
    };

    triggerPad();
    this.musicTimer = window.setInterval(triggerPad, 3900);
    this.harpTimer = window.setInterval(triggerDroplet, 1350);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.harpTimer !== null) {
      window.clearInterval(this.harpTimer);
      this.harpTimer = null;
    }
  }

  // Ultra-soft airy breath only when block changes direction (replaces harsh old beep)
  public playTurnWhisper(speedNorm: number): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(480 + speedNorm * 260, now);
    filt.Q.value = 3.2;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.022, now + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    src.connect(filt);
    filt.connect(env);
    env.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.13);
  }

  // Silky tactile acoustic/glassy slab drop
  public playDrop(tier: 'normal' | 'good' | 'great'): void {
    if (!this.ctx || !this.sfxGain || !this.reverbSend || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Rounded warm low impact body
    const body = ctx.createOscillator();
    const bodyEnv = ctx.createGain();
    body.type = 'sine';
    const startF = tier === 'great' ? 235 : tier === 'good' ? 195 : 162;
    body.frequency.setValueAtTime(startF, now);
    body.frequency.exponentialRampToValueAtTime(58, now + 0.14);

    bodyEnv.gain.setValueAtTime(0.0001, now);
    bodyEnv.gain.linearRampToValueAtTime(0.32, now + 0.006);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

    body.connect(bodyEnv);
    bodyEnv.connect(this.sfxGain);
    bodyEnv.connect(this.reverbSend);
    body.start(now);
    body.stop(now + 0.22);

    // 2. Soft glassy wooden marimba knock transient
    if (this.noiseBuffer) {
      const knock = ctx.createBufferSource();
      knock.buffer = this.noiseBuffer;
      const kFilt = ctx.createBiquadFilter();
      kFilt.type = 'bandpass';
      kFilt.frequency.setValueAtTime(tier === 'great' ? 1600 : 1150, now);
      kFilt.Q.value = 4.5;
      const kEnv = ctx.createGain();
      kEnv.gain.setValueAtTime(0.0001, now);
      kEnv.gain.linearRampToValueAtTime(0.11, now + 0.003);
      kEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      knock.connect(kFilt);
      kFilt.connect(kEnv);
      kEnv.connect(this.sfxGain);
      knock.start(now);
      knock.stop(now + 0.07);
    }

    // 3. Soft harmonic bell kiss on Good / Great
    if (tier !== 'normal') {
      const bell = ctx.createOscillator();
      const bellEnv = ctx.createGain();
      bell.type = 'sine';
      const bf = tier === 'great' ? 587.33 : 440.0;
      bell.frequency.setValueAtTime(bf, now);
      bellEnv.gain.setValueAtTime(0.0001, now);
      bellEnv.gain.linearRampToValueAtTime(tier === 'great' ? 0.14 : 0.085, now + 0.008);
      bellEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      bell.connect(bellEnv);
      bellEnv.connect(this.sfxGain);
      bellEnv.connect(this.reverbSend);
      bell.start(now);
      bell.stop(now + 0.52);
    }
  }

  // Lush celestial harp / crystal chord on PERFECT placement
  public playPerfect(combo: number): void {
    if (!this.ctx || !this.sfxGain || !this.reverbSend || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const idx = Math.min(LYDIAN_RATIOS.length - 1, Math.max(0, combo - 1));
    const root = 293.66 * LYDIAN_RATIOS[idx];

    // Warm low impact anchor so placement still feels solid and physical
    const sub = ctx.createOscillator();
    const subEnv = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(195, now);
    sub.frequency.exponentialRampToValueAtTime(68, now + 0.16);
    subEnv.gain.setValueAtTime(0.0001, now);
    subEnv.gain.linearRampToValueAtTime(0.28, now + 0.006);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    sub.connect(subEnv);
    subEnv.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.26);

    // Arpeggiated crystalline bell triad/maj9 chord blooming into stereo reverb (capped for mobile CPU)
    const intervals = combo >= 3 ? [1, 1.5, 2, 2.5] : [1, 1.5, 2];
    intervals.forEach((ratio, i) => {
      const start = now + i * 0.028;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const env = ctx.createGain();
      const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;

      osc.type = 'sine';
      overtone.type = 'sine';
      osc.frequency.setValueAtTime(root * ratio, start);
      // Soft glassy bell overtone ratio (slightly detuned for silkiness)
      overtone.frequency.setValueAtTime(root * ratio * 2.004, start);

      const amp = (0.16 / (1 + i * 0.25)) * Math.min(1.25, 0.92 + combo * 0.04);
      const decay = 0.72 + i * 0.16 + Math.min(0.45, combo * 0.05);
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(amp, start + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, start + decay);

      const overGain = ctx.createGain();
      overGain.gain.value = 0.24;

      osc.connect(env);
      overtone.connect(overGain);
      overGain.connect(env);

      if (pan) {
        pan.pan.value = (i - (intervals.length - 1) * 0.5) * 0.35;
        env.connect(pan);
        pan.connect(this.sfxGain!);
        pan.connect(this.reverbSend!);
      } else {
        env.connect(this.sfxGain!);
        env.connect(this.reverbSend!);
      }

      osc.start(start);
      overtone.start(start);
      osc.stop(start + decay + 0.06);
      overtone.stop(start + decay + 0.06);
    });
  }

  // Smooth airy whoosh when sliced piece falls away (no harsh sawtooth!)
  public playSliceFall(): void {
    if (!this.ctx || !this.sfxGain || !this.reverbSend || !this.noiseBuffer || !this.sfxEnabled) {
      return;
    }
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(1450, now);
    filt.frequency.exponentialRampToValueAtTime(280, now + 0.34);
    filt.Q.value = 1.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    src.connect(filt);
    filt.connect(env);
    env.connect(this.sfxGain);
    env.connect(this.reverbSend);
    src.start(now);
    src.stop(now + 0.4);
  }

  // Peaceful atmospheric descending piano/pad chord on game over
  public playGameOver(): void {
    if (!this.ctx || !this.sfxGain || !this.reverbSend || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = [392.0, 329.63, 261.63, 196.0, 146.83];

    notes.forEach((freq, i) => {
      const start = now + i * 0.11;
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const env = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.992, start + 1.2);

      filt.type = 'lowpass';
      filt.frequency.value = 1800;

      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.16, start + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 1.45);

      osc.connect(filt);
      filt.connect(env);
      env.connect(this.sfxGain!);
      env.connect(this.reverbSend!);
      osc.start(start);
      osc.stop(start + 1.55);
    });

    // Soft airy dissolve tail
    if (this.noiseBuffer) {
      const air = ctx.createBufferSource();
      air.buffer = this.noiseBuffer;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(950, now);
      f.frequency.exponentialRampToValueAtTime(180, now + 0.9);
      const e = ctx.createGain();
      e.gain.setValueAtTime(0.0001, now);
      e.gain.linearRampToValueAtTime(0.08, now + 0.06);
      e.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
      air.connect(f);
      f.connect(e);
      e.connect(this.reverbSend);
      air.start(now);
      air.stop(now + 1.0);
    }
  }

  // Crisp silky glassy tap sound for UI buttons
  public playUiClick(): void {
    if (!this.ctx || !this.sfxGain || !this.reverbSend || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(1020, now + 0.045);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.09, now + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(env);
    env.connect(this.sfxGain);
    env.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public dispose(): void {
    this.stopMusicLoop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
