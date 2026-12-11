/**
 * Reusable Web Audio API synthesizer for original sci-fi SFX and engine ambience.
 * Handles browser autoplay restrictions, throttling, master volume, and mute persistence.
 */
export class AudioManager {
  private static instance: AudioManager;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;

  private muted = false;
  private masterVolume = 0.5;
  private lastPlayedMs = new Map<string, number>();

  private constructor() {
    try {
      const savedMute = localStorage.getItem('obby_race_muted');
      const savedVol = localStorage.getItem('obby_race_volume');
      if (savedMute !== null) this.muted = savedMute === 'true';
      if (savedVol !== null) {
        const parsed = Number(savedVol);
        if (Number.isFinite(parsed)) {
          this.masterVolume = Math.max(0, Math.min(1, parsed));
        }
      }
    } catch {
      // Ignore storage restrictions
    }
  }

  public static getInstance(): AudioManager {
    if (!AudioManager.instance) {
      AudioManager.instance = new AudioManager();
    }
    return AudioManager.instance;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : this.masterVolume,
        this.ctx.currentTime,
        0.02
      );
    }
    try {
      localStorage.setItem('obby_race_muted', String(muted));
    } catch {
      // Ignore storage errors
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  public setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, Math.round(vol * 100) / 100));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.02);
    }
    try {
      localStorage.setItem('obby_race_volume', String(this.masterVolume));
    } catch {
      // Ignore storage errors
    }
  }

  private canPlay(key: string, minIntervalMs = 60): boolean {
    if (this.muted || this.masterVolume <= 0) return false;
    const now = performance.now();
    const prev = this.lastPlayedMs.get(key) ?? 0;
    if (now - prev < minIntervalMs) return false;
    this.lastPlayedMs.set(key, now);
    return true;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainLevel = 0.25
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationSec);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainLevel, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playCountdownTick(): void {
    if (!this.canPlay('countdown', 200)) return;
    this.playTone(520, 480, 0.14, 'triangle', 0.28);
  }

  public playRaceStart(): void {
    if (!this.canPlay('start', 200)) return;
    this.playTone(523.25, 1046.5, 0.28, 'triangle', 0.32);
  }

  public playLaneSwitch(): void {
    if (!this.canPlay('lane', 70)) return;
    this.playTone(280, 420, 0.08, 'sine', 0.14);
  }

  public playJump(): void {
    if (!this.canPlay('jump', 120)) return;
    this.playTone(240, 680, 0.2, 'sine', 0.22);
  }

  public playRoll(): void {
    if (!this.canPlay('roll', 120)) return;
    this.playTone(460, 220, 0.18, 'sawtooth', 0.14);
  }

  public playAttackFire(): void {
    if (!this.canPlay('attack', 120)) return;
    this.playTone(920, 220, 0.16, 'sawtooth', 0.2);
  }

  public playProjectileHit(): void {
    if (!this.canPlay('proj_hit', 100)) return;
    this.playTone(320, 90, 0.18, 'square', 0.22);
  }

  public playObstacleCollision(): void {
    if (!this.canPlay('obs_hit', 150)) return;
    this.playTone(140, 45, 0.24, 'sawtooth', 0.28);
  }

  public playFinish(isVictory: boolean): void {
    if (!this.canPlay('finish', 300)) return;
    if (isVictory) {
      this.playTone(523.25, 659.25, 0.18, 'triangle', 0.26);
      setTimeout(() => this.playTone(659.25, 783.99, 0.22, 'triangle', 0.26), 130);
      setTimeout(() => this.playTone(783.99, 1046.5, 0.35, 'triangle', 0.3), 270);
    } else {
      this.playTone(440, 349.23, 0.25, 'triangle', 0.22);
      setTimeout(() => this.playTone(349.23, 293.66, 0.35, 'triangle', 0.22), 200);
    }
  }

  public startEngine(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.engineOsc) return;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.value = 58;
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    gain.gain.value = 0.045;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start();

    this.engineOsc = osc;
    this.engineGain = gain;
  }

  public stopEngine(): void {
    if (this.engineOsc) {
      try {
        this.engineOsc.stop();
        this.engineOsc.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.engineOsc = null;
    }
    if (this.engineGain) {
      this.engineGain.disconnect();
      this.engineGain = null;
    }
  }
}
