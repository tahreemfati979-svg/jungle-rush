import { PowerUpType } from './types';

class JungleAudioEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientGain: GainNode | null = null;
  private birdTimer: number | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;

  private soundEnabled = true;
  private musicEnabled = true;
  private ambientRunning = false;
  private musicRunning = false;
  private noiseBuffer: AudioBuffer | null = null;

  public setMuted(muted: boolean): void {
    this.soundEnabled = !muted;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(
        this.soundEnabled ? 0.72 : 0,
        this.ctx.currentTime,
        0.04
      );
    }
    if (!this.soundEnabled) {
      this.stopAmbience();
    }
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(
        enabled ? 0.34 : 0,
        this.ctx.currentTime,
        0.05
      );
    }
    if (!enabled) {
      this.stopMusic();
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.soundEnabled ? 0.72 : 0;
      this.sfxGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.34 : 0;
      this.musicGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.5;
    }
    return buffer;
  }

  private ensureSfx(): AudioContext | null {
    if (!this.soundEnabled) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || !this.sfxGain) return null;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public startAmbience(): void {
    const ctx = this.ensureSfx();
    if (!ctx || !this.sfxGain || this.ambientRunning || !this.noiseBuffer)
      return;

    this.ambientRunning = true;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 1.0);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start();

    this.ambientSource = src;
    this.ambientGain = gain;

    const scheduleChirp = () => {
      if (!this.ambientRunning) return;
      if (this.soundEnabled && this.ctx && this.ctx.state === 'running') {
        this.playJungleChirp();
      }
      this.birdTimer = window.setTimeout(
        scheduleChirp,
        2400 + Math.random() * 3800
      );
    };
    this.birdTimer = window.setTimeout(scheduleChirp, 1200);
  }

  public stopAmbience(): void {
    this.ambientRunning = false;
    if (this.birdTimer !== null) {
      clearTimeout(this.birdTimer);
      this.birdTimer = null;
    }
    if (this.ambientSource) {
      try {
        this.ambientSource.stop();
        this.ambientSource.disconnect();
      } catch {
        // Ignore
      }
      this.ambientSource = null;
    }
    if (this.ambientGain) {
      try {
        this.ambientGain.disconnect();
      } catch {
        // Ignore
      }
      this.ambientGain = null;
    }
  }

  public startMusic(): void {
    if (!this.musicEnabled) return;
    if (!this.ctx) this.unlock();
    if (!this.ctx || !this.musicGain || this.musicRunning) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    this.musicRunning = true;
    this.musicStep = 0;

    // Energetic 136 BPM Jungle Tribal Percussion + Pentatonic Marimba Loop
    const stepMs = 110;
    const bassNotes = [110, 0, 110, 130.81, 146.83, 0, 164.81, 130.81];
    const marimbaNotes = [
      440, 523.25, 659.25, 587.33, 440, 659.25, 783.99, 659.25,
      440, 523.25, 587.33, 783.99, 880, 783.99, 659.25, 523.25,
    ];

    const tickMusic = () => {
      if (!this.musicRunning || !this.musicEnabled || !this.ctx || !this.musicGain)
        return;
      if (this.ctx.state === 'running') {
        const now = this.ctx.currentTime;
        const step = this.musicStep++;

        // Tribal kick / tom pulse on beats
        if (step % 4 === 0 || step % 8 === 6) {
          const tom = this.ctx.createOscillator();
          const tGain = this.ctx.createGain();
          tom.type = 'sine';
          const isAccent = step % 4 === 0;
          tom.frequency.setValueAtTime(isAccent ? 128 : 165, now);
          tom.frequency.exponentialRampToValueAtTime(42, now + 0.11);
          tGain.gain.setValueAtTime(isAccent ? 0.42 : 0.24, now);
          tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
          tom.connect(tGain);
          tGain.connect(this.musicGain);
          tom.start(now);
          tom.stop(now + 0.14);
        }

        // Shaker off-beat
        if (step % 2 === 1 && this.noiseBuffer) {
          const sh = this.ctx.createBufferSource();
          sh.buffer = this.noiseBuffer;
          const hp = this.ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 3200;
          const sGain = this.ctx.createGain();
          sGain.gain.setValueAtTime(0.075, now);
          sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
          sh.connect(hp);
          hp.connect(sGain);
          sGain.connect(this.musicGain);
          sh.start(now);
          sh.stop(now + 0.05);
        }

        // Deep bass groove
        const bassFreq = bassNotes[step % bassNotes.length];
        if (bassFreq > 0 && step % 2 === 0) {
          const bass = this.ctx.createOscillator();
          const bGain = this.ctx.createGain();
          bass.type = 'triangle';
          bass.frequency.setValueAtTime(bassFreq, now);
          bGain.gain.setValueAtTime(0.18, now);
          bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
          bass.connect(bGain);
          bGain.connect(this.musicGain);
          bass.start(now);
          bass.stop(now + 0.2);
        }

        // Marimba melody
        if (step % 2 === 0) {
          const mFreq = marimbaNotes[(step >> 1) % marimbaNotes.length];
          const mar = this.ctx.createOscillator();
          const mGain = this.ctx.createGain();
          mar.type = 'sine';
          mar.frequency.setValueAtTime(mFreq, now);
          mGain.gain.setValueAtTime(0.11, now);
          mGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
          mar.connect(mGain);
          mGain.connect(this.musicGain);
          mar.start(now);
          mar.stop(now + 0.18);
        }
      }
      this.musicTimer = window.setTimeout(tickMusic, stepMs);
    };

    this.musicTimer = window.setTimeout(tickMusic, 60);
  }

  public stopMusic(): void {
    this.musicRunning = false;
    if (this.musicTimer !== null) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playJungleChirp(): void {
    const ctx = this.ensureSfx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const baseFreq = 1650 + Math.random() * 1100;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.35, now + 0.06);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, now + 0.14);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.032, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playFootstep(onWood = false): void {
    const ctx = this.ensureSfx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = onWood ? 'triangle' : 'sine';
    const startFreq = onWood
      ? 145 + Math.random() * 25
      : 95 + Math.random() * 20;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.065);

    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playJump(): void {
    const ctx = this.ensureSfx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.15);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playSlide(): void {
    const ctx = this.ensureSfx();
    if (!ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.28);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.32);
  }

  public playLaneSwitch(): void {
    const ctx = this.ensureSfx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.06);

    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playTurn(): void {
    const ctx = this.ensureSfx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.12);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playCoin(combo = 0): void {
    const ctx = this.ensureSfx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const pitchBoost = Math.min(combo, 10) * 35;
    const f1 = 980 + pitchBoost;
    const f2 = 1480 + pitchBoost * 1.4;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(f1, now);
    osc1.frequency.setValueAtTime(f2, now + 0.045);

    osc2.frequency.setValueAtTime(f1 * 2, now);
    osc2.frequency.setValueAtTime(f2 * 2, now + 0.045);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.sfxGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.19);
    osc2.stop(now + 0.19);
  }

  public playGem(): void {
    const ctx = this.ensureSfx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    [880, 1174.66, 1567.98].forEach((freq, i) => {
      const t = now + i * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playPowerUp(type: PowerUpType): void {
    const ctx = this.ensureSfx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const notesByType: Record<PowerUpType, number[]> = {
      magnet: [440, 554, 659, 880],
      shield: [392, 494, 587, 784],
      boost: [523, 659, 784, 1046],
      multiplier: [494, 622, 740, 988],
      coin_bonus: [587, 740, 880, 1174],
    };
    const notes = notesByType[type];

    notes.forEach((freq, i) => {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playShieldBreak(): void {
    const ctx = this.ensureSfx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    [820, 620, 410].forEach((freq, idx) => {
      const t = now + idx * 0.035;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, t + 0.12);

      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  public playMonsterRoar(): void {
    const ctx = this.ensureSfx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.42);
    osc2.frequency.setValueAtTime(84, now);
    osc2.frequency.exponentialRampToValueAtTime(38, now + 0.42);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.48);
    osc2.stop(now + 0.48);
  }

  public playCrash(): void {
    const ctx = this.ensureSfx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.36);

    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.44);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 600;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.3, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.35);
    }
  }

  public playMilestone(): void {
    const ctx = this.ensureSfx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const t = now + i * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  public playButton(): void {
    const ctx = this.ensureSfx();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.045);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }
}

export const audioEngine = new JungleAudioEngine();
