import { ActiveStringMatch, GuitarStringConfig, NotationStyle, TemperamentId } from '../types/tuner';

const SHARP_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NOTES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const SOLFEGE_NOTES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

/**
 * Standard acoustic "sweetened" cent offsets (inspired by James Taylor / luthier compensation)
 * ordered from lowest string to highest string for 6-string guitars, compensating for
 * steel-string stiffness and nut/fretting sharp pull on thicker and middle strings.
 */
const SWEETENED_6_OFFSETS = [-3, -3, -2, -4, -2, -3];

export function getEffectiveCentOffset(
  stringConfig: GuitarStringConfig,
  stringIndex: number,
  totalStrings: number,
  temperament: TemperamentId
): number {
  if (temperament === 'equal') {
    return 0;
  }
  if (temperament === 'acoustic-sweetened') {
    if (totalStrings === 6) {
      return SWEETENED_6_OFFSETS[stringIndex] ?? -2;
    }
    // Gentle compensation scaled across other string counts
    if (stringIndex === 0) return -3;
    if (stringIndex === totalStrings - 1) return -3;
    return -2;
  }
  return stringConfig.centOffset;
}

export function midiToFrequency(midi: number, a4Reference = 440, centOffset = 0): number {
  return a4Reference * Math.pow(2, (midi - 69 + centOffset / 100) / 12);
}

export function frequencyToMidiFloat(frequency: number, a4Reference = 440): number {
  return 69 + 12 * Math.log2(frequency / a4Reference);
}

export function centsBetweenFrequencies(detectedFreq: number, targetFreq: number): number {
  return 1200 * Math.log2(detectedFreq / targetFreq);
}

export function formatNoteName(
  midi: number,
  notation: NotationStyle = 'sharps',
  includeOctave = true
): string {
  const normalized = ((Math.round(midi) % 12) + 12) % 12;
  const octave = Math.floor(Math.round(midi) / 12) - 1;

  let name = SHARP_NOTES[normalized];
  if (notation === 'flats') {
    name = FLAT_NOTES[normalized];
  } else if (notation === 'solfege') {
    name = SOLFEGE_NOTES[normalized];
  }

  return includeOctave ? `${name}${octave}` : name;
}

export function formatNoteParts(midi: number, notation: NotationStyle = 'sharps'): {
  letter: string;
  accidental: string;
  octave: number;
} {
  const normalized = ((Math.round(midi) % 12) + 12) % 12;
  const octave = Math.floor(Math.round(midi) / 12) - 1;

  let raw = SHARP_NOTES[normalized];
  if (notation === 'flats') raw = FLAT_NOTES[normalized];
  if (notation === 'solfege') raw = SOLFEGE_NOTES[normalized];

  if (raw.endsWith('#') || raw.endsWith('b')) {
    return {
      letter: raw.slice(0, -1),
      accidental: raw.slice(-1),
      octave,
    };
  }
  return { letter: raw, accidental: '', octave };
}

export function matchFrequencyToStrings(
  detectedFreq: number,
  strings: GuitarStringConfig[],
  capoFret: number,
  a4Reference: number,
  temperament: TemperamentId,
  toleranceCents: number,
  lockedStringIndex: number | null
): ActiveStringMatch | null {
  if (strings.length === 0 || detectedFreq <= 0) return null;

  if (lockedStringIndex !== null && strings[lockedStringIndex]) {
    const cfg = strings[lockedStringIndex];
    const targetMidi = cfg.midi + capoFret;
    const centOffset = getEffectiveCentOffset(cfg, lockedStringIndex, strings.length, temperament);
    const targetFreq = midiToFrequency(targetMidi, a4Reference, centOffset);
    const centsOff = centsBetweenFrequencies(detectedFreq, targetFreq);
    return {
      stringIndex: lockedStringIndex,
      targetFrequency: targetFreq,
      targetMidi,
      centsOff,
      inTune: Math.abs(centsOff) <= toleranceCents,
    };
  }

  // Auto-detect closest string in current tuning
  let bestIndex = 0;
  let bestAbsCents = Infinity;
  let bestCents = 0;
  let bestTargetFreq = 0;
  let bestTargetMidi = 0;

  for (let i = 0; i < strings.length; i++) {
    const cfg = strings[i];
    const targetMidi = cfg.midi + capoFret;
    const centOffset = getEffectiveCentOffset(cfg, i, strings.length, temperament);
    const targetFreq = midiToFrequency(targetMidi, a4Reference, centOffset);
    const cents = centsBetweenFrequencies(detectedFreq, targetFreq);
    const absCents = Math.abs(cents);
    if (absCents < bestAbsCents) {
      bestAbsCents = absCents;
      bestCents = cents;
      bestIndex = i;
      bestTargetFreq = targetFreq;
      bestTargetMidi = targetMidi;
    }
  }

  return {
    stringIndex: bestIndex,
    targetFrequency: bestTargetFreq,
    targetMidi: bestTargetMidi,
    centsOff: bestCents,
    inTune: Math.abs(bestCents) <= toleranceCents,
  };
}

export function matchFrequencyChromatic(
  detectedFreq: number,
  a4Reference: number,
  toleranceCents: number
): ActiveStringMatch | null {
  if (detectedFreq <= 0) return null;
  const midiFloat = frequencyToMidiFloat(detectedFreq, a4Reference);
  const nearestMidi = Math.round(midiFloat);
  const targetFrequency = midiToFrequency(nearestMidi, a4Reference, 0);
  const centsOff = centsBetweenFrequencies(detectedFreq, targetFrequency);

  return {
    stringIndex: -1,
    targetFrequency,
    targetMidi: nearestMidi,
    centsOff,
    inTune: Math.abs(centsOff) <= toleranceCents,
  };
}
