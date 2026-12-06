import { GuitarStringConfig, TunerSettings, TuningPreset } from '../types/tuner';

function makeStrings(midis: number[], gauges?: string[]): GuitarStringConfig[] {
  return midis.map((midi, idx) => ({
    id: `s-${idx + 1}`,
    midi,
    centOffset: 0,
    gauge: gauges?.[idx],
  }));
}

const LIGHT_ACOUSTIC_GAUGES = ['.053"', '.042"', '.032"', '.024"', '.016"', '.012"'];

export const BUILTIN_TUNINGS: TuningPreset[] = [
  {
    id: 'standard',
    name: 'Standard',
    category: 'Standard',
    description: 'Classic 6-string acoustic standard tuning (E2 A2 D3 G3 B3 E4)',
    strings: makeStrings([40, 45, 50, 55, 59, 64], LIGHT_ACOUSTIC_GAUGES),
  },
  {
    id: 'drop-d',
    name: 'Drop D',
    category: 'Drop',
    description: '6th string lowered a whole step for resonant low D chords',
    strings: makeStrings([38, 45, 50, 55, 59, 64], LIGHT_ACOUSTIC_GAUGES),
  },
  {
    id: 'half-step-down',
    name: 'Eb Standard (Half-Step Down)',
    category: 'Standard',
    description: 'All strings lowered one semitone for warmer vocal accompaniment',
    strings: makeStrings([39, 44, 49, 54, 58, 63], LIGHT_ACOUSTIC_GAUGES),
  },
  {
    id: 'full-step-down',
    name: 'D Standard (Full-Step Down)',
    category: 'Standard',
    description: 'All strings lowered two semitones for reduced neck tension',
    strings: makeStrings([38, 43, 48, 53, 57, 62], LIGHT_ACOUSTIC_GAUGES),
  },
  {
    id: 'dadgad',
    name: 'DADGAD (Celtic Modal)',
    category: 'Modal & Alternate',
    description: 'Suspended modal tuning prized for fingerstyle & Celtic acoustic',
    strings: makeStrings([38, 45, 50, 55, 57, 62], LIGHT_ACOUSTIC_GAUGES),
  },
  {
    id: 'open-g',
    name: 'Open G',
    category: 'Open',
    description: 'Major G chord open voicing ideal for slide and blues picking',
    strings: makeStrings([38, 43, 50, 55, 59, 62], LIGHT_ACOUSTIC_GAUGES),
  },
  {
    id: 'open-d',
    name: 'Open D (Vestapol)',
    category: 'Open',
    description: 'Rich D major open voicing with deep bass drone',
    strings: makeStrings([38, 45, 50, 54, 57, 62], LIGHT_ACOUSTIC_GAUGES),
  },
  {
    id: 'open-e',
    name: 'Open E',
    category: 'Open',
    description: 'Bright E major open voicing for bottleneck and strumming',
    strings: makeStrings([40, 47, 52, 56, 59, 64], LIGHT_ACOUSTIC_GAUGES),
  },
  {
    id: 'open-c',
    name: 'Open C',
    category: 'Open',
    description: 'Deep, wide C major voicing with booming C2 bass',
    strings: makeStrings([36, 43, 48, 55, 60, 64], LIGHT_ACOUSTIC_GAUGES),
  },
  {
    id: 'double-drop-d',
    name: 'Double Drop D',
    category: 'Drop',
    description: 'Both E strings dropped to D for symmetrical modal voicings',
    strings: makeStrings([38, 45, 50, 55, 59, 62], LIGHT_ACOUSTIC_GAUGES),
  },
  {
    id: 'open-a',
    name: 'Open A',
    category: 'Open',
    description: 'A major chord across all six open strings',
    strings: makeStrings([40, 45, 52, 57, 61, 64], LIGHT_ACOUSTIC_GAUGES),
  },
  {
    id: 'baritone-b',
    name: 'Baritone (B Standard)',
    category: 'Extended',
    description: 'Long-scale acoustic baritone tuned a fourth below standard',
    strings: makeStrings([35, 40, 45, 50, 54, 59], ['.070"', '.056"', '.044"', '.032"', '.024"', '.016"']),
  },
  {
    id: '7-string-standard',
    name: '7-String Acoustic',
    category: 'Extended',
    description: 'Extended low B1 string plus standard 6-string acoustic',
    strings: makeStrings([35, 40, 45, 50, 55, 59, 64]),
  },
  {
    id: '8-string-standard',
    name: '8-String Acoustic',
    category: 'Extended',
    description: 'Extended F#1 and B1 bass strings with standard upper 6',
    strings: makeStrings([30, 35, 40, 45, 50, 55, 59, 64]),
  },
  {
    id: 'tenor-4-string',
    name: 'Tenor Acoustic (4-String)',
    category: 'Extended',
    description: 'Standard fifths tuning for 4-string tenor acoustic guitars',
    strings: makeStrings([48, 55, 62, 69]),
  },
];

export const DEFAULT_TUNER_SETTINGS: TunerSettings = {
  a4Reference: 440,
  capoFret: 0,
  toleranceCents: 3,
  noiseGateDb: -52,
  damping: 'balanced',
  meterStyle: 'needle',
  notation: 'sharps',
  temperament: 'equal',
  guitarStyle: 'dreadnought',
  rawAudioInput: true,
  inTuneChime: true,
  showFrequency: true,
  showSpectrum: true,
  autoStringDetect: true,
  chromaticMode: false,
  selectedDeviceId: 'default',
  theme: 'dark',
};
