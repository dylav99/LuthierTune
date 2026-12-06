import { GuitarStyleId } from '../types/tuner';

/**
 * Synthesizes plucked acoustic guitar notes tailored to different guitar styles
 * (Dreadnought, Classical Nylon, 12-String paired octave/unison, Vintage Parlor, Resonator, Archtop).
 */
class ReferenceTonePlayer {
  private ctx: AudioContext | null = null;
  private activeNodes: AudioNode[] = [];
  private stopTimers: number[] = [];

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public stopCurrent() {
    for (const timer of this.stopTimers) {
      window.clearTimeout(timer);
    }
    this.stopTimers = [];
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

  private scheduleSingleVoice(
    ctx: AudioContext,
    frequency: number,
    startTime: number,
    durationSec: number,
    style: GuitarStyleId,
    gainScale = 1
  ) {
    const masterGain = ctx.createGain();
    const peakGain = 0.28 * gainScale;
    masterGain.gain.setValueAtTime(0.0001, startTime);
    masterGain.gain.linearRampToValueAtTime(peakGain, startTime + (style === 'classical' ? 0.022 : 0.01));
    masterGain.gain.exponentialRampToValueAtTime(0.0006, startTime + durationSec);

    const filter = ctx.createBiquadFilter();

    // Style-specific timbral shaping
    let startCutoff = Math.min(5800, frequency * 9);
    let endCutoff = Math.max(380, frequency * 2.1);
    let filterQ = 1.1;
    let harmonics = [
      { mult: 1, type: 'triangle' as OscillatorType, gain: 0.65, decay: durationSec },
      { mult: 2, type: 'sine' as OscillatorType, gain: 0.28, decay: durationSec * 0.75 },
      { mult: 3, type: 'sine' as OscillatorType, gain: 0.14, decay: durationSec * 0.5 },
      { mult: 4, type: 'sine' as OscillatorType, gain: 0.07, decay: durationSec * 0.35 },
    ];
    let attackNoise = 0.14;

    if (style === 'classical') {
      // Mellow nylon warmth: rounded attack, suppressed upper harmonics
      startCutoff = Math.min(2600, frequency * 4.5);
      endCutoff = Math.max(280, frequency * 1.4);
      filterQ = 0.7;
      harmonics = [
        { mult: 1, type: 'sine', gain: 0.76, decay: durationSec * 0.95 },
        { mult: 2, type: 'triangle', gain: 0.22, decay: durationSec * 0.55 },
        { mult: 3, type: 'sine', gain: 0.07, decay: durationSec * 0.3 },
      ];
      attackNoise = 0.05;
    } else if (style === 'parlor') {
      // Focused midrange vintage woody snap
      startCutoff = Math.min(4200, frequency * 6.5);
      endCutoff = Math.max(420, frequency * 1.8);
      filterQ = 1.6;
      attackNoise = 0.12;
    } else if (style === 'resonator') {
      // Metallic cone sustain & bright upper partials
      startCutoff = Math.min(7200, frequency * 12);
      endCutoff = Math.max(700, frequency * 3.4);
      filterQ = 3.2;
      harmonics = [
        { mult: 1, type: 'triangle', gain: 0.52, decay: durationSec },
        { mult: 2, type: 'sawtooth', gain: 0.24, decay: durationSec * 0.8 },
        { mult: 3, type: 'sine', gain: 0.2, decay: durationSec * 0.65 },
        { mult: 5, type: 'sine', gain: 0.11, decay: durationSec * 0.45 },
      ];
      attackNoise = 0.22;
    } else if (style === 'archtop') {
      // Warm smooth flatwound hollowbody jazz tone
      startCutoff = Math.min(2100, frequency * 3.6);
      endCutoff = Math.max(240, frequency * 1.3);
      filterQ = 0.9;
      harmonics = [
        { mult: 1, type: 'sine', gain: 0.75, decay: durationSec },
        { mult: 2, type: 'triangle', gain: 0.26, decay: durationSec * 0.65 },
        { mult: 3, type: 'sine', gain: 0.06, decay: durationSec * 0.35 },
      ];
      attackNoise = 0.04;
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(startCutoff, startTime);
    filter.frequency.exponentialRampToValueAtTime(endCutoff, startTime + durationSec * 0.75);
    filter.Q.setValueAtTime(filterQ, startTime);

    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    const nodes: AudioNode[] = [masterGain, filter];

    for (const h of harmonics) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = h.type;
      osc.frequency.setValueAtTime(frequency * h.mult, startTime);

      g.gain.setValueAtTime(h.gain, startTime);
      g.gain.exponentialRampToValueAtTime(0.001, startTime + h.decay);

      osc.connect(g);
      g.connect(filter);
      osc.start(startTime);
      osc.stop(startTime + durationSec + 0.05);
      nodes.push(osc, g);
    }

    // Pick / finger transient
    const bufferSize = Math.floor(ctx.sampleRate * 0.018);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(attackNoise, startTime);
    noiseSource.connect(noiseGain);
    noiseGain.connect(filter);
    noiseSource.start(startTime);
    nodes.push(noiseSource, noiseGain);

    this.activeNodes.push(...nodes);
  }

  public playPluckedNote(
    frequency: number,
    durationSec = 2.4,
    style: GuitarStyleId = 'dreadnought'
  ) {
    this.stopCurrent();
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    if (style === 'twelve-string') {
      // Paired course: primary string + slightly detuned unison / octave shimmer
      this.scheduleSingleVoice(ctx, frequency, now, durationSec, 'dreadnought', 0.72);
      const pairedFreq = frequency < 220 ? frequency * 2 * 1.0018 : frequency * 1.0025;
      this.scheduleSingleVoice(ctx, pairedFreq, now + 0.008, durationSec * 0.9, 'dreadnought', 0.45);
    } else {
      this.scheduleSingleVoice(ctx, frequency, now, durationSec, style, 1);
    }

    const timer = window.setTimeout(() => {
      this.stopCurrent();
    }, (durationSec + 0.2) * 1000);
    this.stopTimers.push(timer);
  }

  public strumChord(frequencies: number[], style: GuitarStyleId = 'dreadnought') {
    if (frequencies.length === 0) return;
    this.stopCurrent();
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const durationSec = 2.6;
    const scale = 1 / Math.max(1.8, Math.sqrt(frequencies.length));

    frequencies.forEach((freq, idx) => {
      const onset = now + idx * 0.032;
      if (style === 'twelve-string') {
        this.scheduleSingleVoice(ctx, freq, onset, durationSec, 'dreadnought', scale * 0.72);
        const paired = freq < 220 ? freq * 2 * 1.0018 : freq * 1.0025;
        this.scheduleSingleVoice(ctx, paired, onset + 0.007, durationSec * 0.9, 'dreadnought', scale * 0.42);
      } else {
        this.scheduleSingleVoice(ctx, freq, onset, durationSec, style, scale);
      }
    });

    const timer = window.setTimeout(() => {
      this.stopCurrent();
    }, (durationSec + frequencies.length * 0.04 + 0.2) * 1000);
    this.stopTimers.push(timer);
  }

  public playInTuneChime() {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046.5, now);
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
