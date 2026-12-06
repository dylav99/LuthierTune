import { PitchDetectionResult } from '../types/tuner';

/**
 * McLeod Pitch Method (MPM) with parabolic interpolation.
 * Designed specifically to resist octave jumps on acoustic guitar fundamentals
 * (down to ~45 Hz for drop-tuned 7/8-string guitars up to ~1200 Hz).
 */
export function detectPitchMPM(
  buffer: Float32Array,
  sampleRate: number,
  noiseGateDb: number,
  minFreq = 42,
  maxFreq = 1350
): PitchDetectionResult {
  const n = buffer.length;

  // 1. Remove DC offset and calculate RMS energy
  let mean = 0;
  for (let i = 0; i < n; i++) {
    mean += buffer[i];
  }
  mean /= n;

  let sumSquares = 0;
  for (let i = 0; i < n; i++) {
    const val = buffer[i] - mean;
    sumSquares += val * val;
  }

  const rms = Math.sqrt(sumSquares / n);
  const rmsDb = rms > 1e-7 ? 20 * Math.log10(rms) : -100;

  if (rmsDb < noiseGateDb) {
    return {
      frequency: null,
      clarity: 0,
      rmsDb,
      centsFromNearest: 0,
      nearestMidi: null,
    };
  }

  // 2. Compute Normalized Square Difference Function (NSDF) over relevant lag window
  const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));
  const maxTau = Math.min(Math.floor(n * 0.65), Math.ceil(sampleRate / minFreq));

  if (maxTau <= minTau + 4) {
    return {
      frequency: null,
      clarity: 0,
      rmsDb,
      centsFromNearest: 0,
      nearestMidi: null,
    };
  }

  const nsdf = new Float32Array(maxTau + 1);

  // Prefix sums of squares for O(N) denominator computation per lag
  const prefixSq = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    const v = buffer[i] - mean;
    prefixSq[i + 1] = prefixSq[i] + v * v;
  }

  for (let tau = minTau; tau <= maxTau; tau++) {
    const windowLen = n - tau;
    let acf = 0;
    for (let j = 0; j < windowLen; j++) {
      acf += (buffer[j] - mean) * (buffer[j + tau] - mean);
    }
    const m = prefixSq[windowLen] + (prefixSq[n] - prefixSq[tau]);
    nsdf[tau] = m > 1e-12 ? (2 * acf) / m : 0;
  }

  // 3. Peak picking: find key maxima after positive zero-crossings
  const peaks: Array<{ tau: number; value: number }> = [];
  let inPositiveRegion = false;
  let currentMaxTau = minTau;
  let currentMaxVal = -Infinity;

  // Check if we start in positive region at minTau; wait for first negative dip to avoid lag-0 bleed
  let passedFirstNegative = nsdf[minTau] <= 0;

  for (let tau = minTau; tau <= maxTau; tau++) {
    const val = nsdf[tau];

    if (!passedFirstNegative) {
      if (val <= 0) {
        passedFirstNegative = true;
      }
      continue;
    }

    if (val > 0 && !inPositiveRegion) {
      inPositiveRegion = true;
      currentMaxTau = tau;
      currentMaxVal = val;
    } else if (val > 0 && inPositiveRegion) {
      if (val > currentMaxVal) {
        currentMaxVal = val;
        currentMaxTau = tau;
      }
    } else if (val <= 0 && inPositiveRegion) {
      peaks.push({ tau: currentMaxTau, value: currentMaxVal });
      inPositiveRegion = false;
      currentMaxVal = -Infinity;
    }
  }

  if (inPositiveRegion && currentMaxVal > 0) {
    peaks.push({ tau: currentMaxTau, value: currentMaxVal });
  }

  if (peaks.length === 0) {
    return {
      frequency: null,
      clarity: 0,
      rmsDb,
      centsFromNearest: 0,
      nearestMidi: null,
    };
  }

  // 4. Select the first key peak above relative threshold (MPM rule prevents sub-octave / octave errors)
  let maxPeakValue = 0;
  for (const p of peaks) {
    if (p.value > maxPeakValue) {
      maxPeakValue = p.value;
    }
  }

  // Clarity threshold: ignore noisy/percussive transients
  if (maxPeakValue < 0.55) {
    return {
      frequency: null,
      clarity: maxPeakValue,
      rmsDb,
      centsFromNearest: 0,
      nearestMidi: null,
    };
  }

  const threshold = 0.88 * maxPeakValue;
  let chosen = peaks[0];
  for (const p of peaks) {
    if (p.value >= threshold) {
      chosen = p;
      break;
    }
  }

  // 5. Parabolic interpolation around chosen peak for sub-sample precision
  let refinedTau = chosen.tau;
  if (chosen.tau > minTau && chosen.tau < maxTau) {
    const y0 = nsdf[chosen.tau - 1];
    const y1 = nsdf[chosen.tau];
    const y2 = nsdf[chosen.tau + 1];
    const denom = 2 * (2 * y1 - y0 - y2);
    if (Math.abs(denom) > 1e-10) {
      const delta = (y2 - y0) / denom;
      if (Math.abs(delta) < 1) {
        refinedTau = chosen.tau + delta;
      }
    }
  }

  const frequency = sampleRate / refinedTau;

  if (!Number.isFinite(frequency) || frequency < minFreq || frequency > maxFreq) {
    return {
      frequency: null,
      clarity: 0,
      rmsDb,
      centsFromNearest: 0,
      nearestMidi: null,
    };
  }

  return {
    frequency,
    clarity: Math.min(1, Math.max(0, chosen.value)),
    rmsDb,
    centsFromNearest: 0,
    nearestMidi: null,
  };
}
