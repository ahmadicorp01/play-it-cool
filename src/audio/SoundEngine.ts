import { i18nStore } from '../i18n/translations';

/**
 * 100% Procedural Web Audio API Sound Engine (zero external MP3 assets).
 * Synthesizes an Indonesian "Organ Tunggal / Dangdut-Pop" low-volume background synth loop,
 * vinyl footsteps, eating crunch, syrup slurp, camera shutter, phone ring/mumble,
 * suspicion heartbeat, WO referee whistle blast, win fanfare, and crisp UI clicks.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private crowdSource: AudioBufferSourceNode | null = null;

  private muted = i18nStore.isMuted();
  private unlocked = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private remixMode = false;

  // Cooldown throttles for continuous sounds
  private heartbeatAccum = 0;
  private footstepAccum = 0;
  private eatCrunchAccum = 0;

  constructor() {
    window.addEventListener('pointerdown', this.handleFirstGesture, { passive: true });
    window.addEventListener('keydown', this.handleFirstGesture, { passive: true });
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    i18nStore.setMuted(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.03);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.unlock();
      this.playUiClick();
    }
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.85;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.095;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.56;
      this.sfxGain.connect(this.masterGain);

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = 0.045;
      this.ambienceGain.connect(this.masterGain);

      this.noiseBuffer = this.createWhiteNoiseBuffer(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (!this.unlocked) {
      this.unlocked = true;
      this.startLoungeGamelanLoop();
      this.startCrowdMurmurAmbience();
    }
  }

  public dispose(): void {
    window.removeEventListener('pointerdown', this.handleFirstGesture);
    window.removeEventListener('keydown', this.handleFirstGesture);
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.crowdSource) {
      try {
        this.crowdSource.stop();
      } catch {
        // ignore
      }
      this.crowdSource = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  /**
   * Call once per frame to drive periodic vinyl footsteps, eating crunch, and >70% suspicion heartbeat.
   */
  public updateContinuous(
    dt: number,
    isMoving: boolean,
    isSprinting: boolean,
    isEating: boolean,
    suspicion: number,
  ): void {
    if (!this.unlocked || this.muted) return;

    if (isMoving) {
      const stepInterval = isSprinting ? 0.21 : 0.34;
      this.footstepAccum += dt;
      if (this.footstepAccum >= stepInterval) {
        this.footstepAccum = 0;
        this.playFootstep(isSprinting);
      }
    } else {
      this.footstepAccum = 0.2;
    }

    if (isEating) {
      this.eatCrunchAccum += dt;
      if (this.eatCrunchAccum >= 0.42) {
        this.eatCrunchAccum = 0;
        this.playEatCrunch();
      }
    } else {
      this.eatCrunchAccum = 0.3;
    }

    if (suspicion > 70 && suspicion < 100) {
      const intensity = (suspicion - 70) / 30; // 0..1
      const beatInterval = 0.82 - intensity * 0.34;
      this.heartbeatAccum += dt;
      if (this.heartbeatAccum >= beatInterval) {
        this.heartbeatAccum = 0;
        this.playHeartbeat(intensity);
      }
    } else {
      this.heartbeatAccum = 0.4;
    }
  }

  public playUiClick(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, t);
    osc.frequency.exponentialRampToValueAtTime(980, t + 0.045);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(g).connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  public playFootstep(sprint = false): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const baseFreq = sprint ? 230 + Math.random() * 45 : 175 + Math.random() * 30;
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(68, t + 0.055);
    g.gain.setValueAtTime(sprint ? 0.14 : 0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g).connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  public playEatCrunch(): void {
    if (!this.ready() || !this.noiseBuffer) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    for (let i = 0; i < 2; i++) {
      const start = t + i * 0.07;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400 + i * 450, start);
      filter.Q.value = 2.4;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.24, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.055);

      src.connect(filter).connect(g).connect(this.sfxGain!);
      src.start(start);
      src.stop(start + 0.06);
    }
  }

  public playSirupSlurp(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    // Playful ascending bubbly slurp
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, t);
    osc.frequency.exponentialRampToValueAtTime(920, t + 0.22);
    osc.frequency.exponentialRampToValueAtTime(640, t + 0.28);

    g.gain.setValueAtTime(0.01, t);
    g.gain.linearRampToValueAtTime(0.2, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);

    osc.connect(g).connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.31);
  }

  public playCameraShutter(): void {
    if (!this.ready() || !this.noiseBuffer) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    [0, 0.065].forEach((offset, idx) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer!;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = idx === 0 ? 2200 : 3200;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.32, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.045);

      src.connect(hp).connect(g).connect(this.sfxGain!);
      src.start(t + offset);
      src.stop(t + offset + 0.05);
    });
  }

  public playPhoneRingMumble(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    // Brief retro ring chirp
    [0, 0.09].forEach((offset) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(880, t + offset);
      osc.frequency.setValueAtTime(1174, t + offset + 0.035);
      g.gain.setValueAtTime(0.11, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.075);
      osc.connect(g).connect(this.sfxGain!);
      osc.start(t + offset);
      osc.stop(t + offset + 0.08);
    });

    // Cute chibi mumble syllables ("hmm-mhm-ya")
    [0.2, 0.31, 0.42].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const f = i === 1 ? 340 : 285;
      osc.frequency.setValueAtTime(f, t + offset);
      osc.frequency.linearRampToValueAtTime(f + 45, t + offset + 0.07);
      g.gain.setValueAtTime(0.14, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.09);
      osc.connect(g).connect(this.sfxGain!);
      osc.start(t + offset);
      osc.stop(t + offset + 0.095);
    });
  }

  public playHeartbeat(intensity01: number): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const vol = 0.22 + intensity01 * 0.25;

    [0, 0.14].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 78 : 66, t + offset);
      osc.frequency.exponentialRampToValueAtTime(36, t + offset + 0.11);
      g.gain.setValueAtTime(idx === 0 ? vol : vol * 0.72, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.12);
      osc.connect(g).connect(this.sfxGain!);
      osc.start(t + offset);
      osc.stop(t + offset + 0.13);
    });
  }

  public playPickup(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.055);
      g.gain.setValueAtTime(0.2, t + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.12);
      osc.connect(g).connect(this.sfxGain!);
      osc.start(t + i * 0.055);
      osc.stop(t + i * 0.055 + 0.13);
    });
  }

  public playBuffPositive(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    [587.33, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.07);
      g.gain.setValueAtTime(0.18, t + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.07 + 0.15);
      osc.connect(g).connect(this.sfxGain!);
      osc.start(t + i * 0.07);
      osc.stop(t + i * 0.07 + 0.16);
    });
  }

  public playBuffPenalty(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.linearRampToValueAtTime(165, t + 0.24);
    g.gain.setValueAtTime(0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(g).connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.27);
  }

  /**
   * Dramatic sub-bass drop + crisp bronze alert ping when WO or Dika detects Budi!
   */
  public playAlert(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    // Dramatic sub-bass drop!
    const sub = ctx.createOscillator();
    const subG = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(118, t);
    sub.frequency.exponentialRampToValueAtTime(38, t + 0.34);
    subG.gain.setValueAtTime(0.36, t);
    subG.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    sub.connect(subG).connect(this.sfxGain!);
    sub.start(t);
    sub.stop(t + 0.4);

    // Crisp alert chime overtone
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(784, t);
    osc.frequency.setValueAtTime(1046.5, t + 0.065);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g).connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  /**
   * Iconic sharp WO referee pea-whistle blast (trill-modulated dual high tones).
   */
  public playWhistleBlast(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const g = ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(2720, t);
    osc2.frequency.setValueAtTime(3040, t);

    // Classic pea-whistle trill at 28Hz
    lfo.type = 'sine';
    lfo.frequency.value = 28;
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);
    lfoGain.connect(osc2.frequency);

    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.03);
    g.gain.setValueAtTime(0.3, t + 0.48);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.72);

    osc1.connect(g);
    osc2.connect(g);
    g.connect(this.sfxGain!);

    osc1.start(t);
    osc2.start(t);
    lfo.start(t);
    osc1.stop(t + 0.75);
    osc2.stop(t + 0.75);
    lfo.stop(t + 0.75);
  }

  /**
   * Celebratory brass/organ fanfare jingle on Win / Secret Ending!
   */
  public playWinFanfare(isSecret = false): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const seq = isSecret
      ? [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5]
      : [523.25, 659.25, 783.99, 1046.5];

    seq.forEach((freq, i) => {
      const start = t + i * 0.1;
      const dur = i === seq.length - 1 ? 0.55 : 0.14;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.24, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(g).connect(this.sfxGain!);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }

  /**
   * Snappy stylized voice blip for the Comic Prologue typewriter dialogue.
   */
  public playVoiceBlip(pitchHz = 420): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const jitter = (Math.random() - 0.5) * 45;
    osc.frequency.setValueAtTime(Math.max(180, pitchHz + jitter), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(140, pitchHz * 1.18 + jitter), t + 0.032);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
    osc.connect(g).connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.042);
  }

  /**
   * Hilarious synthesized comic panel sound effects for the 4-panel Prologue.
   */
  public playComicSfx(kind: 'broke' | 'dangdut' | 'batik' | 'clue'): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    if (kind === 'broke') {
      // Wah-wah sad trombone slide for empty bank balance!
      const notes = [311.13, 293.66, 277.18, 246.94];
      notes.forEach((f, i) => {
        const start = t + i * 0.16;
        const dur = i === 3 ? 0.36 : 0.14;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 900;
        osc.frequency.setValueAtTime(f, start);
        if (i === 3) osc.frequency.linearRampToValueAtTime(f - 28, start + dur);
        g.gain.setValueAtTime(0.16, start);
        g.gain.exponentialRampToValueAtTime(0.001, start + dur);
        osc.connect(filt).connect(g).connect(this.sfxGain!);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
    } else if (kind === 'dangdut') {
      // Iconic bouncy organ tunggal dangdut riff + kendang pop!
      const riff = [523.25, 659.25, 783.99, 659.25, 880.0];
      riff.forEach((f, i) => {
        const start = t + i * 0.085;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'square';
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 1800;
        osc.frequency.setValueAtTime(f, start);
        g.gain.setValueAtTime(0.13, start);
        g.gain.exponentialRampToValueAtTime(0.001, start + 0.11);
        osc.connect(filt).connect(g).connect(this.sfxGain!);
        osc.start(start);
        osc.stop(start + 0.12);
      });
    } else if (kind === 'batik') {
      // Dramatic anime/comic swoosh + heroic Batik power-up chord!
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(420, t);
        bp.frequency.exponentialRampToValueAtTime(2400, t + 0.18);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.24, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        src.connect(bp).connect(ng).connect(this.sfxGain!);
        src.start(t);
        src.stop(t + 0.24);
      }
      [261.63, 329.63, 392.0, 523.25].forEach((f) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t + 0.16);
        g.gain.setValueAtTime(0.14, t + 0.16);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.56);
        osc.connect(g).connect(this.sfxGain!);
        osc.start(t + 0.16);
        osc.stop(t + 0.58);
      });
    } else {
      // Dramatic clue stamp / mystery reveal sting!
      const notes = [440, 554.37, 659.25];
      notes.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t + i * 0.06);
        g.gain.setValueAtTime(0.2, t + i * 0.06);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.06 + 0.26);
        osc.connect(g).connect(this.sfxGain!);
        osc.start(t + i * 0.06);
        osc.stop(t + i * 0.06 + 0.28);
      });
    }
  }

  /**
   * Dramatic electrical breaker trip + power-down sweep for Fuse Box Blackout sabotage!
   */
  public playPowerDown(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    // Electric spark crackle
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2600;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      src.connect(hp).connect(g).connect(this.sfxGain!);
      src.start(t);
      src.stop(t + 0.15);
    }

    // Power-down pitch drop
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(1400, t);
    filt.frequency.exponentialRampToValueAtTime(180, t + 0.55);
    osc.frequency.setValueAtTime(440, t + 0.05);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.62);
    g.gain.setValueAtTime(0.24, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    osc.connect(filt).connect(g).connect(this.sfxGain!);
    osc.start(t + 0.05);
    osc.stop(t + 0.68);
  }

  public playPowerRestore(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.25);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(g).connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  public playHideSlip(entering: boolean): void {
    if (!this.ready() || !this.noiseBuffer) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(entering ? 1200 : 800, t);
    bp.frequency.exponentialRampToValueAtTime(entering ? 520 : 1550, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    src.connect(bp).connect(g).connect(this.sfxGain!);
    src.start(t);
    src.stop(t + 0.18);
  }

  /**
   * 3-tone Wedding PA Announcement chime ("Ding-Dong-Ding!").
   */
  public playPaChime(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    [659.25, 830.61, 987.77].forEach((freq, i) => {
      const start = t + i * 0.14;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.22, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      osc.connect(g).connect(this.sfxGain!);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  /**
   * Iconic Indonesian sinetron dramatic plot-twist zoom sting ("JENG-JENG-JEEEENG!").
   */
  public playDramaticTwist(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    // Deep dramatic bass boom
    const boom = ctx.createOscillator();
    const bg = ctx.createGain();
    boom.type = 'sawtooth';
    boom.frequency.setValueAtTime(110, t);
    boom.frequency.exponentialRampToValueAtTime(42, t + 0.65);
    bg.gain.setValueAtTime(0.32, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    boom.connect(bg).connect(this.sfxGain!);
    boom.start(t);
    boom.stop(t + 0.72);

    // Classic dissonant sinetron brass hits
    [0, 0.18, 0.38].forEach((off, idx) => {
      const freqs = idx === 2 ? [293.66, 369.99, 440, 554.37] : [277.18, 329.63];
      freqs.forEach((f) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 1500;
        osc.frequency.setValueAtTime(f, t + off);
        const dur = idx === 2 ? 0.72 : 0.14;
        g.gain.setValueAtTime(0.11, t + off);
        g.gain.exponentialRampToValueAtTime(0.001, t + off + dur);
        osc.connect(filt).connect(g).connect(this.sfxGain!);
        osc.start(t + off);
        osc.stop(t + off + dur + 0.02);
      });
    });
  }

  /**
   * Act 4 Lockdown Gate slam + warning klaxon!
   */
  public playLockdownAlarm(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    [0, 0.24, 0.48].forEach((off) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(520, t + off);
      osc.frequency.linearRampToValueAtTime(340, t + off + 0.19);
      g.gain.setValueAtTime(0.16, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.21);
      osc.connect(g).connect(this.sfxGain!);
      osc.start(t + off);
      osc.stop(t + off + 0.22);
    });
  }

  /**
   * Tactile clinking / plastic rustling tick during 3.0s Hold-to-Pack/Scoop!
   */
  public playPackRustle(isSoup = false): void {
    if (!this.ready() || !this.noiseBuffer) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    if (isSoup) {
      // Crisp ceramic & stainless cutlery clink harmonics
      [1820, 2740].forEach((base, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base + Math.random() * 220, t + idx * 0.015);
        g.gain.setValueAtTime(idx === 0 ? 0.14 : 0.07, t + idx * 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        osc.connect(g).connect(this.sfxGain!);
        osc.start(t + idx * 0.015);
        osc.stop(t + 0.1);
      });
    } else {
      // Plastic Tupperware snap & rustle
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2100 + Math.random() * 500;
      bp.Q.value = 2.0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      src.connect(bp).connect(g).connect(this.sfxGain!);
      src.start(t);
      src.stop(t + 0.08);
    }
  }

  /**
   * Crowd applause burst for Golden Spotlight Emote or Viral Ending!
   */
  public playApplause(): void {
    if (!this.ready() || !this.noiseBuffer) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const start = t + i * 0.065;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100 + (i % 3) * 350;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.11);
      src.connect(bp).connect(g).connect(this.sfxGain!);
      src.start(start);
      src.stop(start + 0.12);
    }
  }

  /**
   * Comedic sad dangdut-galau synth flute phrase for Ending 3 ("Ikhlasin Mantan")!
   */
  public playGalauBallad(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const melody = [
      { f: 440, d: 0.28, o: 0 },
      { f: 493.88, d: 0.24, o: 0.3 },
      { f: 523.25, d: 0.42, o: 0.56 },
      { f: 493.88, d: 0.26, o: 1.02 },
      { f: 392.0, d: 0.65, o: 1.32 },
    ];
    for (const m of melody) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(m.f, t + m.o);
      g.gain.setValueAtTime(0.01, t + m.o);
      g.gain.linearRampToValueAtTime(0.22, t + m.o + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + m.o + m.d);
      osc.connect(g).connect(this.sfxGain!);
      osc.start(t + m.o);
      osc.stop(t + m.o + m.d + 0.03);
    }
  }

  public setRemixMode(active: boolean): void {
    this.remixMode = active;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(active ? 0.22 : 0.085, this.ctx.currentTime, 0.06);
    }
  }

  /**
   * Crisp detective radar ping + magnifying clue chime for Staff WO's "Tanya Saksi" ability!
   */
  public playDetectiveScan(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const notes = [659.25, 880, 1174.66];
    notes.forEach((freq, i) => {
      const start = t + i * 0.075;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.06, start + 0.14);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.22, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(g).connect(this.sfxGain!);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  /**
   * Dramatic wedding crowd gasp ("OOHHH!!") when Staff WO catches a Penyusup ("TERCYDUK!!")!
   */
  public playCrowdGasp(): void {
    if (!this.ready() || !this.noiseBuffer) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    // Breathy chorus formant gasp sweep
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1350, t);
    bp.frequency.exponentialRampToValueAtTime(620, t + 0.36);
    bp.Q.value = 3.2;

    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, t);
    ng.gain.linearRampToValueAtTime(0.36, t + 0.06);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    src.connect(bp).connect(ng).connect(this.sfxGain!);
    src.start(t);
    src.stop(t + 0.44);

    // Subtle vocal chord "ooh!" harmonics
    [330, 415.3, 493.88].forEach((f) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f * 1.12, t + 0.03);
      osc.frequency.exponentialRampToValueAtTime(f * 0.86, t + 0.38);
      g.gain.setValueAtTime(0.001, t + 0.03);
      g.gain.linearRampToValueAtTime(0.09, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      osc.connect(g).connect(this.sfxGain!);
      osc.start(t + 0.03);
      osc.stop(t + 0.42);
    });
  }

  /**
   * Crisp rising golden bell chime when a Penyusup completes an objective task!
   */
  public playTaskCompleteChime(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const start = t + i * 0.065;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.24, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, start + (i === 3 ? 0.36 : 0.16));
      osc.connect(g).connect(this.sfxGain!);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  }

  /** Playful rising struggle tap thump while mashing MERONTA! */
  public playWiggleTick(progress01: number): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const base = 240 + Math.min(1, Math.max(0, progress01)) * 320;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.38, t + 0.06);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    osc.connect(g).connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  /** Dramatic comic boing + kick whoosh when Penyusup breaks free from WO! */
  public playBreakFree(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(760, t + 0.16);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.28);
    g.gain.setValueAtTime(0.26, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    osc.connect(lp).connect(g).connect(this.sfxGain!);
    osc.start(t);
    osc.stop(t + 0.34);

    [587.33, 880, 1174.66].forEach((f, i) => {
      const o2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(f, t + 0.06 + i * 0.05);
      g2.gain.setValueAtTime(0.18, t + 0.06 + i * 0.05);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.22 + i * 0.05);
      o2.connect(g2).connect(this.sfxGain!);
      o2.start(t + 0.06 + i * 0.05);
      o2.stop(t + 0.24 + i * 0.05);
    });
  }

  /** Heavy Pos Satpam steel gate slam + golden padlock clunk! */
  public playPadlockSlam(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    // Low iron gate impact thud
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(135, t);
    sub.frequency.exponentialRampToValueAtTime(34, t + 0.22);
    sg.gain.setValueAtTime(0.42, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    sub.connect(sg).connect(this.sfxGain!);
    sub.start(t);
    sub.stop(t + 0.28);

    // Metallic clank + padlock snap
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1150;
      bp.Q.value = 4.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.32, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      src.connect(bp).connect(ng).connect(this.sfxGain!);
      src.start(t);
      src.stop(t + 0.2);
    }

    // Crisp padlock bolt latch
    [820, 1240].forEach((freq, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(freq, t + 0.14 + i * 0.05);
      g.gain.setValueAtTime(0.14, t + 0.14 + i * 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22 + i * 0.05);
      o.connect(g).connect(this.sfxGain!);
      o.start(t + 0.14 + i * 0.05);
      o.stop(t + 0.24 + i * 0.05);
    });
  }

  /** Soft cheeky key jingle played ONLY for the stealthy pickpocket player! */
  public playKeyJingle(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const notes = [2349.3, 2793.8, 3136.0, 2637.0, 3520.0];
    notes.forEach((f, i) => {
      const start = t + i * 0.042;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.13, start + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      o.connect(g).connect(this.sfxGain!);
      o.start(start);
      o.stop(start + 0.15);
    });
  }

  /** Satisfying padlock click + celebratory escape unlock chime! */
  public playPadlockOpen(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    [980, 1480, 1975.5, 2637].forEach((f, i) => {
      const start = t + i * 0.06;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = i < 2 ? 'square' : 'triangle';
      o.frequency.setValueAtTime(f, start);
      g.gain.setValueAtTime(i < 2 ? 0.14 : 0.22, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + (i === 3 ? 0.34 : 0.12));
      o.connect(g).connect(this.sfxGain!);
      o.start(start);
      o.stop(start + 0.36);
    });
  }

  /** Crisp mechanical pin click on hitting the green sweet spot in Tusuk Sate lockpick! */
  public playLockpickTick(stage: number): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const base = 740 + stage * 220;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(base, t);
    o.frequency.exponentialRampToValueAtTime(base * 1.45, t + 0.08);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g).connect(this.sfxGain!);
    o.start(t);
    o.stop(t + 0.13);
  }

  /** Loud metallic KLANG! on missing the green arc in Tusuk Sate lockpick! */
  public playLockpickClang(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    // Inharmonic metallic bell clang
    [412, 683, 1147, 1790].forEach((freq, idx) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = idx % 2 === 0 ? 'sawtooth' : 'square';
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq;
      bp.Q.value = 6.0;
      o.frequency.setValueAtTime(freq, t);
      o.frequency.exponentialRampToValueAtTime(freq * 0.92, t + 0.42);
      g.gain.setValueAtTime(0.22 / (idx * 0.4 + 1), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
      o.connect(bp).connect(g).connect(this.sfxGain!);
      o.start(t);
      o.stop(t + 0.46);
    });
  }

  /** Watery Es Sirup / Food Plate splash rescue SFX! */
  public playSplashThrow(): void {
    if (!this.ready() || !this.noiseBuffer) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1900, t);
    bp.frequency.exponentialRampToValueAtTime(620, t + 0.28);
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.36, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    src.connect(bp).connect(g).connect(this.sfxGain!);
    src.start(t);
    src.stop(t + 0.32);

    const bonk = ctx.createOscillator();
    const bg = ctx.createGain();
    bonk.type = 'sine';
    bonk.frequency.setValueAtTime(340, t);
    bonk.frequency.exponentialRampToValueAtTime(110, t + 0.14);
    bg.gain.setValueAtTime(0.24, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    bonk.connect(bg).connect(this.sfxGain!);
    bonk.start(t);
    bonk.stop(t + 0.17);
  }

  /** Metallic rattle when jailed player bangs on the Pos Satpam gate! */
  public playGateBang(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    [0, 0.09].forEach((off) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(290 + off * 400, t + off);
      o.frequency.exponentialRampToValueAtTime(140, t + off + 0.08);
      g.gain.setValueAtTime(0.18, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.09);
      o.connect(g).connect(this.sfxGain!);
      o.start(t + off);
      o.stop(t + off + 0.1);
    });
  }

  /**
   * Warm subtle wedding reception crowd murmur ambience (filtered pink-ish noise loop).
   */
  private startCrowdMurmurAmbience(): void {
    if (!this.ctx || !this.ambienceGain || this.crowdSource) return;

    const ctx = this.ctx;
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Smooth pink-ish noise approximation for soft conversational wedding chatter bed
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.015) * 0.8;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 540;
    bp.Q.value = 0.85;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1150;

    src.connect(bp).connect(lp).connect(this.ambienceGain);
    src.start();
    this.crowdSource = src;
  }

  /**
   * Warm Acoustic Gamelan & Bossa-Nova Wedding Lounge Chord Loop:
   * Replaces repetitive 8-bit chiptune with lush electric-piano bossa chords (Cmaj7 -> Am7 -> Dm9 -> G13),
   * shimmering pentatonic Gamelan metallophone accents, warm upright bass, and brushed shaker!
   */
  private startLoungeGamelanLoop(): void {
    if (this.bgmTimer !== null) return;

    // 4-bar Bossa-Nova / Acoustic Lounge progression (each bar = 8 eighth-note steps -> 32 steps total)
    const chords: Array<number[]> = [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [246.94, 329.63, 392.0, 440.0], // G13
    ];
    const bassRoots = [130.81, 110.0, 146.83, 98.0];
    const bassFifths = [196.0, 164.81, 220.0, 146.83];

    // Shimmering Pelog/Pentatonic acoustic Gamelan saron plinks
    const gamelanNotes: Array<number | null> = [
      523.25, null, null, 659.25, null, 587.33, null, null,
      440.0, null, 523.25, null, null, 659.25, null, null,
      587.33, null, null, 659.25, null, 783.99, null, null,
      659.25, null, 587.33, null, 523.25, null, null, null,
    ];

    const stepMs = 215; // Relaxed warm ~139 BPM eighth-note bossa lounge groove
    this.bgmTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.muted || this.ctx.state !== 'running') return;

      const t = this.ctx.currentTime + 0.02;
      const step = this.bgmStep % 32;
      const bar = (step / 8) | 0;
      const inBar = step % 8;
      this.bgmStep += 1;

      // 1. Warm Bossa-Nova Syncopated Rhodes/Acoustic Lounge Chords (steps 0, 3, 6 of each bar!)
      if (inBar === 0 || inBar === 3 || inBar === 6 || (this.remixMode && inBar % 2 === 0)) {
        const notes = chords[bar];
        const dur = inBar === 0 ? 0.56 : 0.36;
        for (let i = 0; i < notes.length; i++) {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = this.remixMode ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(notes[i], t);
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.11, t + 0.025);
          g.gain.exponentialRampToValueAtTime(0.001, t + dur);
          osc.connect(g).connect(this.musicGain);
          osc.start(t);
          osc.stop(t + dur + 0.03);
        }
      }

      // 2. Warm Upright Acoustic Bass (or Punchy Dangdut Disco Fever Bass Synth during Remix!)
      if (this.remixMode) {
        // Driving 8th-note upbeat Dangdut Disco octave-pumping bass synth + punchy kick thump!
        const bFreq = inBar % 2 === 0 ? bassRoots[bar] : bassFifths[bar];
        const osc = this.ctx.createOscillator();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(bFreq * (inBar % 4 === 3 ? 2.0 : 1.0), t);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1150, t);
        lp.frequency.exponentialRampToValueAtTime(320, t + 0.18);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.46, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
        osc.connect(lp).connect(g).connect(this.musicGain);
        osc.start(t);
        osc.stop(t + 0.2);

        // Kendang / Disco 4-on-the-floor kick pulse on even steps!
        if (inBar % 2 === 0) {
          const kick = this.ctx.createOscillator();
          const kg = this.ctx.createGain();
          kick.type = 'sine';
          kick.frequency.setValueAtTime(145, t);
          kick.frequency.exponentialRampToValueAtTime(42, t + 0.12);
          kg.gain.setValueAtTime(0.55, t);
          kg.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
          kick.connect(kg).connect(this.musicGain);
          kick.start(t);
          kick.stop(t + 0.15);
        }
      } else if (inBar === 0 || inBar === 4 || inBar === 7) {
        const bFreq = inBar === 4 ? bassFifths[bar] : bassRoots[bar];
        const osc = this.ctx.createOscillator();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(bFreq, t);
        lp.type = 'lowpass';
        lp.frequency.value = 420;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.32, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        osc.connect(lp).connect(g).connect(this.musicGain);
        osc.start(t);
        osc.stop(t + 0.45);
      }

      // 3. Delicate Shimmering Acoustic Gamelan Metallophone Accent (fundamental + soft bell harmonic)
      const gFreq = gamelanNotes[step];
      if (gFreq) {
        const mul = this.remixMode ? 1.5 : 1.0;
        [1, 2.02].forEach((ratio, idx) => {
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(gFreq * mul * ratio, t);
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.04, t + 0.01);
          g.gain.exponentialRampToValueAtTime(0.001, t + (idx === 0 ? 0.62 : 0.24));
          osc.connect(g).connect(this.musicGain!);
          osc.start(t);
          osc.stop(t + 0.65);
        });
      }

      // 4. Soft Brushed Bossa Shaker + Subtle Kendang Pulse during Koplo Remix
      if (this.noiseBuffer && (inBar % 2 === 1 || this.remixMode)) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 6200;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(this.remixMode ? 0.09 : 0.045, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
        src.connect(hp).connect(g).connect(this.musicGain);
        src.start(t);
        src.stop(t + 0.05);
      }
    }, stepMs);
  }

  private ready(): boolean {
    return this.unlocked && !this.muted && this.ctx !== null && this.sfxGain !== null;
  }

  private createWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.4);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private readonly handleFirstGesture = (): void => {
    this.unlock();
  };
}
