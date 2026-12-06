/**
 * Synthesizes a warm, acoustic-guitar-inspired plucked reference tone using Web Audio API.
 * Uses layered harmonic oscillators with rapid upper-harmonic decay + soft pick transient.
 */
class ReferenceTonePlayer {
  private ctx: AudioContext | null = null;
  private activeNodes: AudioNode[] = [];
  private stopTimer: number | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public stopCurrent() {
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeNodes = [];
  }

  public playPluckedNote(frequency: number, durationSec = 2.6) {
    this.stopCurrent();
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(0.32, now + 0.012);
    masterGain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);

    // Warm acoustic body low-pass filter that darkens over time like real strings
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(5500, frequency * 9), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(400, frequency * 2.2), now + durationSec * 0.75);
    filter.Q.setValueAtTime(1.2, now);

    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Harmonic stack mimicking wound/plain acoustic guitar string partials
    const harmonics = [
      { mult: 1, type: 'triangle' as OscillatorType, gain: 0.65, decay: durationSec },
      { mult: 2, type: 'sine' as OscillatorType, gain: 0.28, decay: durationSec * 0.75 },
      { mult: 3, type: 'sine' as OscillatorType, gain: 0.14, decay: durationSec * 0.5 },
      { mult: 4, type: 'sine' as OscillatorType, gain: 0.07, decay: durationSec * 0.35 },
    ];

    const nodes: AudioNode[] = [masterGain, filter];

    for (const h of harmonics) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = h.type;
      osc.frequency.setValueAtTime(frequency * h.mult, now);

      g.gain.setValueAtTime(h.gain, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + h.decay);

      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      osc.stop(now + durationSec + 0.05);
      nodes.push(osc, g);
    }

    // Subtle pick attack click
    const bufferSize = Math.floor(ctx.sampleRate * 0.018);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.16, now);
    noiseSource.connect(noiseGain);
    noiseGain.connect(filter);
    noiseSource.start(now);
    nodes.push(noiseSource, noiseGain);

    this.activeNodes = nodes;
    this.stopTimer = window.setTimeout(() => {
      this.stopCurrent();
    }, (durationSec + 0.15) * 1000);
  }

  public playInTuneChime() {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046.5, now); // C6 soft bell
    osc.frequency.exponentialRampToValueAtTime(1318.5, now + 0.08);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }
}

export const referenceTonePlayer = new ReferenceTonePlayer();
