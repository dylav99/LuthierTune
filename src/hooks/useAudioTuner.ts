import { useCallback, useEffect, useRef, useState } from 'react';
import { detectPitchMPM } from '../audio/pitchDetection';
import { DampingMode } from '../types/tuner';

export interface AudioDeviceOption {
  deviceId: string;
  label: string;
}

export interface LiveAudioFrame {
  frequency: number | null;
  smoothedFrequency: number | null;
  clarity: number;
  rmsDb: number;
  waveform: Float32Array;
  spectrum: Uint8Array;
  centHistory: number[];
}

interface UseAudioTunerOptions {
  noiseGateDb: number;
  damping: DampingMode;
  rawAudioInput: boolean;
  selectedDeviceId: string;
}

export function useAudioTuner({
  noiseGateDb,
  damping,
  rawAudioInput,
  selectedDeviceId,
}: UseAudioTunerOptions) {
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [devices, setDevices] = useState<AudioDeviceOption[]>([]);
  const [sampleRate, setSampleRate] = useState(48000);
  const [frame, setFrame] = useState<LiveAudioFrame>({
    frequency: null,
    smoothedFrequency: null,
    clarity: 0,
    rmsDb: -90,
    waveform: new Float32Array(256),
    spectrum: new Uint8Array(128),
    centHistory: [],
  });

  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const pitchAnalyserRef = useRef<AnalyserNode | null>(null);
  const visualAnalyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);

  const noiseGateRef = useRef(noiseGateDb);
  const dampingRef = useRef(damping);
  noiseGateRef.current = noiseGateDb;
  dampingRef.current = damping;

  // Smoothing & stability state
  const recentFreqsRef = useRef<number[]>([]);
  const smoothedFreqRef = useRef<number | null>(null);
  const silenceFramesRef = useRef(0);
  const centHistoryRef = useRef<number[]>([]);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const inputs = list
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Microphone ${idx + 1}`,
        }));
      setDevices(inputs);
    } catch {
      // Permission not yet granted or unsupported
    }
  }, []);

  useEffect(() => {
    void refreshDevices();
    if (navigator.mediaDevices?.addEventListener) {
      const handler = () => void refreshDevices();
      navigator.mediaDevices.addEventListener('devicechange', handler);
      return () => navigator.mediaDevices.removeEventListener('devicechange', handler);
    }
  }, [refreshDevices]);

  const stopListening = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (ctxRef.current && ctxRef.current.state !== 'closed') {
      void ctxRef.current.close();
      ctxRef.current = null;
    }
    pitchAnalyserRef.current = null;
    visualAnalyserRef.current = null;
    recentFreqsRef.current = [];
    smoothedFreqRef.current = null;
    silenceFramesRef.current = 0;
    setIsListening(false);
    setFrame((prev) => ({
      ...prev,
      frequency: null,
      smoothedFrequency: null,
      clarity: 0,
      rmsDb: -90,
    }));
  }, []);

  const startListening = useCallback(async () => {
    setError(null);
    stopListening();

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone access is not supported in this browser.');
      return;
    }

    try {
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: !rawAudioInput,
        noiseSuppression: !rawAudioInput,
        autoGainControl: !rawAudioInput,
        ...(selectedDeviceId && selectedDeviceId !== 'default'
          ? { deviceId: { exact: selectedDeviceId } }
          : {}),
      };

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
      });

      streamRef.current = stream;
      void refreshDevices();

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx({ latencyHint: 'interactive' });
      ctxRef.current = ctx;
      setSampleRate(ctx.sampleRate);

      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const source = ctx.createMediaStreamSource(stream);

      // Conditioning chain for pitch accuracy: remove rumble (<40 Hz) and pick transients (>1250 Hz)
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 40;
      highpass.Q.value = 0.7;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 1250;
      lowpass.Q.value = 0.7;

      const pitchAnalyser = ctx.createAnalyser();
      pitchAnalyser.fftSize = 4096;

      const visualAnalyser = ctx.createAnalyser();
      visualAnalyser.fftSize = 2048;
      visualAnalyser.smoothingTimeConstant = 0.72;

      source.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(pitchAnalyser);

      // Raw source to visual analyser so user sees full harmonic overtones
      source.connect(visualAnalyser);

      pitchAnalyserRef.current = pitchAnalyser;
      visualAnalyserRef.current = visualAnalyser;
      setIsListening(true);

      const timeBuffer = new Float32Array(pitchAnalyser.fftSize);
      const rawWaveBuffer = new Float32Array(visualAnalyser.fftSize);
      const freqBuffer = new Uint8Array(visualAnalyser.frequencyBinCount);

      let frameCounter = 0;

      const loop = () => {
        if (!pitchAnalyserRef.current || !visualAnalyserRef.current || !ctxRef.current) return;

        pitchAnalyserRef.current.getFloatTimeDomainData(timeBuffer);
        visualAnalyserRef.current.getFloatTimeDomainData(rawWaveBuffer);
        visualAnalyserRef.current.getByteFrequencyData(freqBuffer);

        const result = detectPitchMPM(
          timeBuffer,
          ctxRef.current.sampleRate,
          noiseGateRef.current
        );

        let nextSmoothed = smoothedFreqRef.current;

        if (result.frequency !== null && result.clarity >= 0.6) {
          silenceFramesRef.current = 0;

          // Median filter over last 3 detections to reject single-frame octave glitches
          recentFreqsRef.current.push(result.frequency);
          if (recentFreqsRef.current.length > 3) {
            recentFreqsRef.current.shift();
          }
          const sorted = [...recentFreqsRef.current].sort((a, b) => a - b);
          const medianFreq = sorted[Math.floor(sorted.length / 2)];

          // If pitch jumped significantly (> ~60 cents, i.e., plucking a new string), snap faster
          const alphaMap: Record<DampingMode, number> = {
            fast: 0.45,
            balanced: 0.24,
            smooth: 0.12,
          };
          const alpha = alphaMap[dampingRef.current];

          if (
            nextSmoothed === null ||
            Math.abs(1200 * Math.log2(medianFreq / nextSmoothed)) > 65
          ) {
            nextSmoothed = medianFreq;
          } else {
            nextSmoothed = nextSmoothed + alpha * (medianFreq - nextSmoothed);
          }
          smoothedFreqRef.current = nextSmoothed;
        } else {
          silenceFramesRef.current += 1;
          if (silenceFramesRef.current > 24) {
            smoothedFreqRef.current = null;
            nextSmoothed = null;
            recentFreqsRef.current = [];
          }
        }

        // Downsample waveform for UI rendering
        const waveSlice = new Float32Array(256);
        const step = Math.floor(rawWaveBuffer.length / 256);
        for (let i = 0; i < 256; i++) {
          waveSlice[i] = rawWaveBuffer[i * step];
        }

        // Keep lower ~3kHz spectrum bins (roughly first 140 bins at 48kHz / 2048 FFT)
        const specSlice = new Uint8Array(128);
        for (let i = 0; i < 128; i++) {
          specSlice[i] = freqBuffer[i];
        }

        // Update UI state at ~30fps-60fps cleanly
        frameCounter += 1;
        if (frameCounter % 1 === 0) {
          setFrame({
            frequency: result.frequency,
            smoothedFrequency: nextSmoothed,
            clarity: result.clarity,
            rmsDb: result.rmsDb,
            waveform: waveSlice,
            spectrum: specSlice,
            centHistory: centHistoryRef.current,
          });
        }

        rafRef.current = requestAnimationFrame(loop);
      };

      rafRef.current = requestAnimationFrame(loop);
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone permission was denied. Allow microphone access in your browser settings to tune.'
          : err instanceof DOMException && err.name === 'NotFoundError'
          ? 'No microphone input was detected on this device.'
          : 'Unable to open audio input. Check your microphone connection and try again.';
      setError(msg);
      stopListening();
    }
  }, [rawAudioInput, selectedDeviceId, refreshDevices, stopListening]);

  // Restart stream cleanly when audio constraints or device change while active
  const isListeningRef = useRef(isListening);
  isListeningRef.current = isListening;
  useEffect(() => {
    if (isListeningRef.current) {
      void startListening();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawAudioInput, selectedDeviceId]);

  useEffect(() => {
    return () => {
      stopListening();
    };
  }, [stopListening]);

  return {
    isListening,
    error,
    devices,
    sampleRate,
    frame,
    startListening,
    stopListening,
    refreshDevices,
  };
}
