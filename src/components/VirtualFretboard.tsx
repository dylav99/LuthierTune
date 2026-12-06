import React, { useEffect, useMemo, useState } from 'react';
import { Check, HelpCircle, Play, RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import { referenceTonePlayer } from '../audio/toneGenerator';
import { BEGINNER_CHORDS, GUITAR_STYLES } from '../data/guitarStyles';
import {
  ChordVoicing,
  FretboardOverlayMode,
  GuitarStringConfig,
  GuitarStyleId,
  NotationStyle,
  TemperamentId,
} from '../types/tuner';
import {
  centsBetweenFrequencies,
  formatNoteName,
  getEffectiveCentOffset,
  midiToFrequency,
} from '../utils/musicTheory';

interface VirtualFretboardProps {
  strings: GuitarStringConfig[];
  capoFret: number;
  a4Reference: number;
  notation: NotationStyle;
  temperament: TemperamentId;
  guitarStyle: GuitarStyleId;
  selectedChord: ChordVoicing | null;
  onSelectChord: (chord: ChordVoicing | null) => void;
  onChangeGuitarStyle: (style: GuitarStyleId) => void;
  isListening: boolean;
  detectedFrequency: number | null;
  toleranceCents: number;
  onAskTutorAboutChord: (chordName: string) => void;
}

const TOTAL_FRETS = 12;
const SINGLE_INLAY_FRETS = new Set([3, 5, 7, 9]);
const DOUBLE_INLAY_FRET = 12;

const INTERVAL_NAMES = ['R', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7'];

export const VirtualFretboard: React.FC<VirtualFretboardProps> = ({
  strings,
  capoFret,
  a4Reference,
  notation,
  temperament,
  guitarStyle,
  selectedChord,
  onSelectChord,
  onChangeGuitarStyle,
  isListening,
  detectedFrequency,
  toleranceCents,
  onAskTutorAboutChord,
}) => {
  const [overlayMode, setOverlayMode] = useState<FretboardOverlayMode>('fingers');
  const [customFrets, setCustomFrets] = useState<number[]>(() => strings.map(() => 0));
  const [lastPlucked, setLastPlucked] = useState<{ stringIdx: number; fret: number } | null>(null);
  const [verifiedStrings, setVerifiedStrings] = useState<Set<number>>(new Set());

  const activeStyle = useMemo(
    () => GUITAR_STYLES.find((s) => s.id === guitarStyle) ?? GUITAR_STYLES[0],
    [guitarStyle]
  );

  // Sync customFrets length if string count changes
  useEffect(() => {
    setCustomFrets((prev) => {
      if (prev.length === strings.length) return prev;
      return strings.map((_, idx) => prev[idx] ?? 0);
    });
  }, [strings]);

  // Reset mic chord verification when chord or capo changes
  useEffect(() => {
    setVerifiedStrings(new Set());
  }, [selectedChord, capoFret, strings]);

  // Determine active fret per string (chord relative to capo, or free-play customFrets)
  const effectiveChordFrets = useMemo(() => {
    if (!selectedChord) return customFrets;
    return strings.map((_, idx) => {
      const chordFret = selectedChord.frets[idx];
      if (chordFret === undefined) return -1;
      if (chordFret < 0) return -1;
      return chordFret + capoFret;
    });
  }, [selectedChord, customFrets, strings, capoFret]);

  // Root MIDI for interval calculations (lowest non-muted string of chord)
  const rootMidi = useMemo(() => {
    for (let i = 0; i < strings.length; i++) {
      const fret = effectiveChordFrets[i];
      if (fret >= 0) {
        return strings[i].midi + fret;
      }
    }
    return strings[0]?.midi ?? 40;
  }, [strings, effectiveChordFrets]);

  // Check if live microphone frequency matches any target note of the selected chord
  const micMatchedStringIdx = useMemo(() => {
    if (!isListening || !detectedFrequency) return null;
    for (let idx = 0; idx < strings.length; idx++) {
      const targetFret = selectedChord ? effectiveChordFrets[idx] : capoFret;
      if (targetFret < 0) continue;
      const cfg = strings[idx];
      const offset = getEffectiveCentOffset(cfg, idx, strings.length, temperament);
      const targetFreq = midiToFrequency(cfg.midi + targetFret, a4Reference, offset);
      const cents = Math.abs(centsBetweenFrequencies(detectedFrequency, targetFreq));
      if (cents <= Math.max(toleranceCents, 8)) {
        return idx;
      }
    }
    return null;
  }, [
    isListening,
    detectedFrequency,
    strings,
    selectedChord,
    effectiveChordFrets,
    capoFret,
    a4Reference,
    temperament,
    toleranceCents,
  ]);

  useEffect(() => {
    if (micMatchedStringIdx !== null && selectedChord) {
      setVerifiedStrings((prev) => {
        if (prev.has(micMatchedStringIdx)) return prev;
        const next = new Set(prev);
        next.add(micMatchedStringIdx);
        return next;
      });
    }
  }, [micMatchedStringIdx, selectedChord]);

  const getFrequencyForPosition = (stringIdx: number, fret: number) => {
    const cfg = strings[stringIdx];
    const offset = getEffectiveCentOffset(cfg, stringIdx, strings.length, temperament);
    return midiToFrequency(cfg.midi + fret, a4Reference, offset);
  };

  const handleFretClick = (stringIdx: number, fret: number) => {
    const freq = getFrequencyForPosition(stringIdx, fret);
    referenceTonePlayer.playPluckedNote(freq, 2.2, guitarStyle);
    setLastPlucked({ stringIdx, fret });

    if (!selectedChord) {
      setCustomFrets((prev) =>
        prev.map((f, idx) => (idx === stringIdx ? (f === fret ? capoFret : fret) : f))
      );
    }
  };

  const handleStrumActive = () => {
    const freqs: number[] = [];
    strings.forEach((_, idx) => {
      const f = effectiveChordFrets[idx];
      if (f >= 0) {
        freqs.push(getFrequencyForPosition(idx, f));
      }
    });
    referenceTonePlayer.strumChord(freqs, guitarStyle);
  };

  const handleArpeggiateActive = () => {
    const activeEntries: Array<{ idx: number; fret: number; freq: number }> = [];
    strings.forEach((_, idx) => {
      const f = effectiveChordFrets[idx];
      if (f >= 0) {
        activeEntries.push({ idx, fret: f, freq: getFrequencyForPosition(idx, f) });
      }
    });
    activeEntries.forEach((entry, step) => {
      window.setTimeout(() => {
        referenceTonePlayer.playPluckedNote(entry.freq, 1.5, guitarStyle);
        setLastPlucked({ stringIdx: entry.idx, fret: entry.fret });
      }, step * 260);
    });
  };

  // Display strings from top (highest pitch / 1st string) to bottom (lowest pitch / 6th string)
  const displayIndices = useMemo(
    () => Array.from({ length: strings.length }, (_, i) => strings.length - 1 - i),
    [strings.length]
  );

  // Progressive fret width percentages (scaled realistically from nut to 12th fret)
  const fretWeights = useMemo(() => {
    const weights: number[] = [];
    for (let f = 1; f <= TOTAL_FRETS; f++) {
      weights.push(Math.pow(0.944, f - 1));
    }
    const total = weights.reduce((a, b) => a + b, 0);
    return weights.map((w) => (w / total) * 100);
  }, []);

  const totalSoundingInChord = selectedChord
    ? effectiveChordFrets.filter((f) => f >= 0).length
    : 0;

  return (
    <section className="w-full p-5 sm:p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111621] space-y-5">
      {/* Header & Guitar Style Selector */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Interactive Virtual Fretboard & Guitar Styles
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {activeStyle.name} · {activeStyle.woodTone} · {activeStyle.nutLabel}
            {capoFret > 0 ? ` · Capo Fret ${capoFret}` : ''}
          </p>
        </div>

        {/* Guitar Style Segmented Control */}
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
          {GUITAR_STYLES.map((style) => (
            <button
              key={style.id}
              type="button"
              onClick={() => onChangeGuitarStyle(style.id)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                guitarStyle === style.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
              title={style.subtitle}
            >
              {style.id === 'dreadnought'
                ? 'Dreadnought'
                : style.id === 'classical'
                ? 'Classical'
                : style.id === 'twelve-string'
                ? '12-String'
                : style.id === 'parlor'
                ? 'Parlor'
                : style.id === 'resonator'
                ? 'Resonator'
                : 'Archtop'}
            </button>
          ))}
        </div>
      </div>

      {/* Chord Picker & Action Bar */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Chord Voicings:
            </span>
            <button
              type="button"
              onClick={() => onSelectChord(null)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                selectedChord === null
                  ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-400'
              }`}
            >
              Free Play
            </button>
            {BEGINNER_CHORDS.map((chord) => {
              const active = selectedChord?.id === chord.id;
              return (
                <button
                  key={chord.id}
                  type="button"
                  onClick={() => onSelectChord(chord)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-amber-500 bg-amber-500 text-slate-950 font-semibold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  {chord.name.split(' ')[0]}
                </button>
              );
            })}
            {selectedChord?.category === 'AI Suggested' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <Sparkles className="w-3 h-3" />
                {selectedChord.name}
              </span>
            )}
          </div>

          {/* Fretboard Label Overlay Selector */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 shrink-0">
            {(
              [
                { id: 'fingers', label: 'Fingers' },
                { id: 'notes', label: 'Notes' },
                { id: 'intervals', label: 'Intervals' },
              ] as Array<{ id: FretboardOverlayMode; label: string }>
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setOverlayMode(mode.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  overlayMode === mode.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* Active Chord Guidance & Audio Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-2.5 px-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5 text-xs">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {selectedChord ? selectedChord.name : 'Free Play Mode'}
            </span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="text-slate-600 dark:text-slate-400">
              {selectedChord
                ? selectedChord.strumNote
                : 'Click any fret to hear notes in the selected guitar style, or build a custom shape.'}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {selectedChord && isListening && (
              <span className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mr-1">
                <Check className="w-3.5 h-3.5" />
                Mic Check {verifiedStrings.size}/{totalSoundingInChord}
              </span>
            )}
            {selectedChord && verifiedStrings.size > 0 && (
              <button
                type="button"
                onClick={() => setVerifiedStrings(new Set())}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                Reset Check
              </button>
            )}
            <button
              type="button"
              onClick={handleArpeggiateActive}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Arpeggiate
            </button>
            <button
              type="button"
              onClick={handleStrumActive}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Strum
            </button>
            {selectedChord && (
              <button
                type="button"
                onClick={() => onAskTutorAboutChord(selectedChord.name)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-500 hover:text-amber-500 transition-colors cursor-pointer whitespace-nowrap"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                Ask AI Tutor
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Horizontal Fretboard Surface */}
      <div className="w-full overflow-x-auto pb-1">
        <div className="min-w-[760px] select-none">
          {/* Fret Numbers Header */}
          <div className="flex items-center mb-1.5 pl-16 pr-2">
            <div className="w-10 shrink-0 text-center text-[10px] font-mono text-slate-400">
              Open
            </div>
            <div className="flex-1 flex">
              {fretWeights.map((widthPct, idx) => {
                const fretNum = idx + 1;
                const isMarker = SINGLE_INLAY_FRETS.has(fretNum) || fretNum === DOUBLE_INLAY_FRET;
                return (
                  <div
                    key={fretNum}
                    style={{ width: `${widthPct}%` }}
                    className={`text-center text-[11px] font-mono tabular-nums ${
                      isMarker
                        ? 'text-amber-600 dark:text-amber-400 font-semibold'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {fretNum}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Fretboard Neck Body */}
          <div className="flex items-stretch">
            {/* Left Open / Mute String Labels */}
            <div className="w-16 shrink-0 flex flex-col justify-between py-2 pr-2">
              {displayIndices.map((strIdx) => {
                const stringNumber = strings.length - strIdx;
                const openMidi = strings[strIdx].midi + capoFret;
                const openName = formatNoteName(openMidi, notation, true);
                const chordFret = effectiveChordFrets[strIdx];
                const isMuted = selectedChord !== null && chordFret < 0;
                const isOpenChord =
                  selectedChord !== null && chordFret === capoFret;
                const isVerified = verifiedStrings.has(strIdx);

                return (
                  <div
                    key={strings[strIdx].id}
                    className="h-9 flex items-center justify-between gap-1 text-xs font-mono"
                  >
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 w-4">
                      {stringNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => !isMuted && handleFretClick(strIdx, capoFret)}
                      className={`px-1.5 py-0.5 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                        isMuted
                          ? 'text-rose-500 bg-rose-500/10 cursor-default'
                          : isVerified
                          ? 'text-emerald-400 bg-emerald-500/20 ring-1 ring-emerald-500'
                          : isOpenChord
                          ? 'text-amber-500 bg-amber-500/15 ring-1 ring-amber-500/50'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                      }`}
                      title={isMuted ? 'Muted string (do not strum)' : `Pluck open ${openName}`}
                    >
                      {isMuted ? '✕' : isOpenChord ? `O ${openName}` : openName}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Tonewood Neck Surface */}
            <div
              className={`relative flex-1 flex rounded-r-lg border-2 ${activeStyle.fretboardBorder} bg-gradient-to-b ${activeStyle.fretboardBg} shadow-inner overflow-hidden`}
            >
              {/* Nut / Open Column */}
              <div className="w-10 shrink-0 relative border-r-[5px] border-[#e8dfd1] bg-black/25 flex flex-col justify-between py-2 z-10">
                {displayIndices.map((strIdx) => {
                  const openFret = capoFret;
                  const isMicMatch = micMatchedStringIdx === strIdx;
                  const isPlucked =
                    lastPlucked?.stringIdx === strIdx && lastPlucked?.fret === openFret;

                  return (
                    <button
                      key={`nut-${strings[strIdx].id}`}
                      type="button"
                      onClick={() => handleFretClick(strIdx, openFret)}
                      className="h-9 w-full flex items-center justify-center relative cursor-pointer group"
                      aria-label={`Pluck open string ${strings.length - strIdx}`}
                    >
                      {(isMicMatch || isPlucked) && (
                        <span
                          className={`w-4 h-4 rounded-full ${
                            isMicMatch
                              ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.9)]'
                              : 'bg-amber-400'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Frets 1..12 */}
              <div className="flex-1 flex relative">
                {/* Inlays Layer */}
                <div className="absolute inset-0 flex pointer-events-none">
                  {fretWeights.map((widthPct, idx) => {
                    const fretNum = idx + 1;
                    const isSingle = SINGLE_INLAY_FRETS.has(fretNum);
                    const isDouble = fretNum === DOUBLE_INLAY_FRET;

                    return (
                      <div
                        key={`inlay-${fretNum}`}
                        style={{ width: `${widthPct}%` }}
                        className="relative h-full border-r border-[#b8bec8]/55 flex items-center justify-center"
                      >
                        {activeStyle.inlayStyle !== 'none' && isSingle && (
                          <div
                            className={
                              activeStyle.inlayStyle === 'diamonds'
                                ? 'w-3 h-3 rotate-45 bg-[#ebe4d5]/80'
                                : activeStyle.inlayStyle === 'blocks'
                                ? 'w-4 h-7 rounded-[2px] bg-[#ebe4d5]/75'
                                : 'w-3 h-3 rounded-full bg-[#ebe4d5]/75'
                            }
                          />
                        )}
                        {activeStyle.inlayStyle !== 'none' && isDouble && (
                          <div className="flex flex-col justify-between h-[58%] items-center">
                            <div
                              className={
                                activeStyle.inlayStyle === 'diamonds'
                                  ? 'w-2.5 h-2.5 rotate-45 bg-[#ebe4d5]/80'
                                  : activeStyle.inlayStyle === 'blocks'
                                  ? 'w-3.5 h-4 rounded-[2px] bg-[#ebe4d5]/75'
                                  : 'w-2.5 h-2.5 rounded-full bg-[#ebe4d5]/75'
                              }
                            />
                            <div
                              className={
                                activeStyle.inlayStyle === 'diamonds'
                                  ? 'w-2.5 h-2.5 rotate-45 bg-[#ebe4d5]/80'
                                  : activeStyle.inlayStyle === 'blocks'
                                  ? 'w-3.5 h-4 rounded-[2px] bg-[#ebe4d5]/75'
                                  : 'w-2.5 h-2.5 rounded-full bg-[#ebe4d5]/75'
                              }
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Virtual Capo Clamp Bar */}
                {capoFret > 0 && capoFret <= TOTAL_FRETS && (
                  <div
                    className="absolute top-0 bottom-0 z-20 pointer-events-none flex items-center justify-end pr-1"
                    style={{
                      left: `${fretWeights.slice(0, capoFret - 1).reduce((a, b) => a + b, 0)}%`,
                      width: `${fretWeights[capoFret - 1]}%`,
                    }}
                  >
                    <div className="w-2.5 h-[94%] rounded-sm bg-gradient-to-b from-slate-200 via-slate-400 to-slate-200 border border-slate-700 shadow-md" />
                  </div>
                )}

                {/* Strings & Interactive Fret Cells */}
                <div className="relative z-10 flex-1 flex flex-col justify-between py-2">
                  {displayIndices.map((strIdx) => {
                    const isWound = strIdx < Math.ceil(strings.length * 0.65);
                    const thickness =
                      1.2 + ((strings.length - 1 - strIdx) / Math.max(1, strings.length - 1)) * 2.1;

                    // String Material Color
                    const wireColor =
                      activeStyle.stringMaterial === 'nylon'
                        ? isWound
                          ? 'bg-[#d4d4d8]'
                          : 'bg-[#f4f4f5]/85'
                        : activeStyle.stringMaterial === 'nickel' ||
                          activeStyle.stringMaterial === 'steel'
                        ? 'bg-[#cbd5e1]'
                        : isWound
                        ? 'bg-[#d99b52]'
                        : 'bg-[#e2e8f0]';

                    const activeFret = effectiveChordFrets[strIdx];
                    const fingerNum = selectedChord?.fingers[strIdx] ?? 0;

                    return (
                      <div key={`str-row-${strings[strIdx].id}`} className="h-9 relative flex items-center">
                        {/* Physical String Wire(s) */}
                        <div className="absolute inset-x-0 pointer-events-none flex flex-col gap-[2px]">
                          <div
                            className={`w-full ${wireColor} shadow-xs`}
                            style={{ height: `${thickness.toFixed(2)}px` }}
                          />
                          {activeStyle.isDoubleCourse && (
                            <div
                              className={`w-full ${wireColor} opacity-85`}
                              style={{ height: `${Math.max(1, thickness * 0.65).toFixed(2)}px` }}
                            />
                          )}
                        </div>

                        {/* Clickable Fret Positions 1..12 */}
                        {fretWeights.map((widthPct, fIdx) => {
                          const fretNum = fIdx + 1;
                          const isChordFreted = activeFret === fretNum;
                          const isVerified = isChordFreted && verifiedStrings.has(strIdx);
                          const isPlucked =
                            lastPlucked?.stringIdx === strIdx && lastPlucked?.fret === fretNum;
                          const isMicMatch = isChordFreted && micMatchedStringIdx === strIdx;
                          const noteMidi = strings[strIdx].midi + fretNum;
                          const noteText = formatNoteName(noteMidi, notation, false);
                          const intervalText =
                            INTERVAL_NAMES[((noteMidi - rootMidi) % 12 + 12) % 12];

                          let markerLabel = noteText;
                          if (overlayMode === 'fingers' && selectedChord && fingerNum > 0) {
                            markerLabel = String(fingerNum);
                          } else if (overlayMode === 'intervals') {
                            markerLabel = intervalText;
                          }

                          return (
                            <button
                              key={`cell-${strIdx}-${fretNum}`}
                              type="button"
                              onClick={() => handleFretClick(strIdx, fretNum)}
                              style={{ width: `${widthPct}%` }}
                              className="h-full flex items-center justify-center relative cursor-pointer group focus-visible:outline-2 focus-visible:outline-amber-400"
                              title={`String ${strings.length - strIdx}, Fret ${fretNum} (${formatNoteName(noteMidi, notation, true)})`}
                            >
                              {isChordFreted ? (
                                <span
                                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono font-bold shadow-md transition-transform ${
                                    isVerified || isMicMatch
                                      ? 'bg-emerald-500 text-slate-950 ring-2 ring-emerald-200 scale-105'
                                      : isPlucked
                                      ? 'bg-amber-300 text-slate-950 scale-110'
                                      : 'bg-amber-500 text-slate-950 group-hover:scale-105'
                                  }`}
                                >
                                  {markerLabel}
                                </span>
                              ) : (
                                <span
                                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono font-semibold transition-opacity ${
                                    isPlucked
                                      ? 'bg-amber-400 text-slate-950 opacity-100'
                                      : 'bg-slate-900/85 text-slate-100 opacity-0 group-hover:opacity-100'
                                  }`}
                                >
                                  {noteText}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Clean Typographic Fingering Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <span className="font-sans font-medium text-slate-700 dark:text-slate-300">
            Finger Guide:
          </span>
          <span>1 Index</span>
          <span aria-hidden="true">·</span>
          <span>2 Middle</span>
          <span aria-hidden="true">·</span>
          <span>3 Ring</span>
          <span aria-hidden="true">·</span>
          <span>4 Pinky</span>
          <span aria-hidden="true">·</span>
          <span>O Open</span>
          <span aria-hidden="true">·</span>
          <span>✕ Mute</span>
        </div>
        <span className="text-[11px]">
          {isListening
            ? 'Play each fretted string cleanly to verify with your microphone.'
            : 'Start microphone to practice & verify chord notes in real time.'}
        </span>
      </div>
    </section>
  );
};
