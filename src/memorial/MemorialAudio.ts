/**
 * Optional procedural ambient space soundscape using the Web Audio API.
 * - Zero external audio assets or copyrighted music.
 * - Strictly disabled by default; starts only after explicit user interaction.
 * - Independent volume control with gentle fade-in / fade-out envelopes.
 */
export class MemorialAmbientAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private oscillators: OscillatorNode[] = [];
  private lfo: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;
  private active = false;
  private volume = 0.28;

  private ensureGraph(): boolean {
    if (this.ctx) return true;
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return false;

    const ctx = new AudioCtor();
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    filter.Q.value = 0.7;

    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Soft open fifth / suspended warm harmonic bed (C2, G2, D3, A3)
    const freqs = [65.41, 98.0, 146.83, 220.0];
    const detunes = [-4, 2.5, -2, 3.5];
    const gains = [0.22, 0.16, 0.11, 0.06];

    const oscs: OscillatorNode[] = [];
    for (let i = 0; i < freqs.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freqs[i];
      osc.detune.value = detunes[i];

      const g = ctx.createGain();
      g.gain.value = gains[i];

      osc.connect(g);
      g.connect(filter);
      osc.start();
      oscs.push(osc);
    }

    // Ultra-slow harmonic filter breathing (0.035 Hz ≈ 28s cycle)
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.035;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 95;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    this.ctx = ctx;
    this.masterGain = masterGain;
    this.filter = filter;
    this.oscillators = oscs;
    this.lfo = lfo;
    this.lfoGain = lfoGain;
    return true;
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain && this.active) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.volume * 0.45, now, 0.25);
    }
  }

  public async setEnabled(enabled: boolean) {
    if (enabled) {
      if (!this.ensureGraph() || !this.ctx || !this.masterGain) return;
      if (this.ctx.state === 'suspended') {
        try {
          await this.ctx.resume();
        } catch {
          return;
        }
      }
      this.active = true;
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(this.volume * 0.45, now + 2.4);
    } else if (this.ctx && this.masterGain) {
      this.active = false;
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0, now + 1.6);
    }
  }

  public dispose() {
    this.active = false;
    try {
      for (const osc of this.oscillators) osc.stop();
      this.lfo?.stop();
      this.ctx?.close();
    } catch {
      // Ignore already-closed audio nodes
    }
    this.oscillators = [];
    this.lfo = null;
    this.lfoGain = null;
    this.filter = null;
    this.masterGain = null;
    this.ctx = null;
  }
}
