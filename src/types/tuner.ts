export type NotationStyle = 'sharps' | 'flats' | 'solfege';

export type MeterStyle = 'needle' | 'strobe' | 'trace';

export type DampingMode = 'fast' | 'balanced' | 'smooth';

export type TemperamentId = 'equal' | 'acoustic-sweetened' | 'custom';

export type ThemeMode = 'dark' | 'light';

export interface GuitarStringConfig {
  /** 1-based string number where 1 is highest pitch (e.g. high e) or ordered low-to-high */
  id: string;
  /** MIDI note number (e.g. 40 = E2, 45 = A2, 50 = D3, 55 = G3, 59 = B3, 64 = E4) */
  midi: number;
  /** Per-string custom cent offset (-25 to +25 cents) */
  centOffset: number;
  /** String gauge indicator (optional display metadata in mm or inches) */
  gauge?: string;
}

export interface TuningPreset {
  id: string;
  name: string;
  category: 'Standard' | 'Drop' | 'Open' | 'Modal & Alternate' | 'Extended' | 'Custom';
  description: string;
  /** Ordered from lowest/thickest string to highest/thinnest string */
  strings: GuitarStringConfig[];
  isCustom?: boolean;
}

export type GuitarStyleId =
  | 'dreadnought'
  | 'classical'
  | 'twelve-string'
  | 'parlor'
  | 'resonator'
  | 'archtop';

export type FretboardOverlayMode = 'fingers' | 'notes' | 'intervals';

export interface GuitarStyleSpec {
  id: GuitarStyleId;
  name: string;
  subtitle: string;
  woodTone: string;
  fretboardBg: string;
  fretboardBorder: string;
  inlayStyle: 'dots' | 'none' | 'diamonds' | 'blocks';
  stringMaterial: 'bronze' | 'nylon' | 'steel' | 'nickel';
  isDoubleCourse?: boolean;
  nutLabel: string;
}

export interface ChordVoicing {
  id: string;
  name: string;
  category: 'Beginner Open' | 'Minor & 7th' | 'Barre & Intermediate' | 'AI Suggested';
  difficulty: 'Beginner' | 'Intermediate';
  /** Length matches string count; -1 = muted (X), 0 = open (O), 1..15 = fret */
  frets: number[];
  /** 0 = open/muted, 1 = index, 2 = middle, 3 = ring, 4 = pinky */
  fingers: number[];
  strumNote: string;
}

export interface TunerSettings {
  a4Reference: number; // 415 - 466 Hz, default 440
  capoFret: number; // 0 - 12
  toleranceCents: number; // 1, 3, 5, 10
  noiseGateDb: number; // -65 to -20 dB
  damping: DampingMode;
  meterStyle: MeterStyle;
  notation: NotationStyle;
  temperament: TemperamentId;
  guitarStyle: GuitarStyleId;
  rawAudioInput: boolean; // disables browser AGC/NS/EC for pure acoustic harmonics
  inTuneChime: boolean;
  showFrequency: boolean;
  showSpectrum: boolean;
  autoStringDetect: boolean;
  chromaticMode: boolean;
  selectedDeviceId: string;
  theme: ThemeMode;
}

export interface PitchDetectionResult {
  frequency: number | null;
  clarity: number; // 0 to 1
  rmsDb: number; // -100 to 0
  centsFromNearest: number;
  nearestMidi: number | null;
}

export interface ActiveStringMatch {
  stringIndex: number; // 0-based index in current tuning array
  targetFrequency: number;
  targetMidi: number; // includes capo
  centsOff: number; // negative = flat, positive = sharp
  inTune: boolean;
}
