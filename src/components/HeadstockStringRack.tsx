import React from 'react';
import { Check, Lock, Minus, Plus, RotateCcw, Sliders, Unlock, Volume2 } from 'lucide-react';
import { GuitarStringConfig, NotationStyle, TemperamentId } from '../types/tuner';
import { formatNoteName, getEffectiveCentOffset, midiToFrequency } from '../utils/musicTheory';

interface HeadstockStringRackProps {
  strings: GuitarStringConfig[];
  capoFret: number;
  a4Reference: number;
  notation: NotationStyle;
  temperament: TemperamentId;
  activeStringIndex: number | null;
  lockedStringIndex: number | null;
  tunedStringIndices: Set<number>;
  isEditMode: boolean;
  onToggleEditMode: () => void;
  onSelectString: (index: number) => void;
  onClearLock: () => void;
  onPlayReference: (frequency: number) => void;
  onChangeStringMidi: (index: number, deltaMidi: number) => void;
  onChangeStringCentOffset: (index: number, centOffset: number) => void;
  onAddString: () => void;
  onRemoveString: (index: number) => void;
  onResetTuned: () => void;
}

export const HeadstockStringRack: React.FC<HeadstockStringRackProps> = ({
  strings,
  capoFret,
  a4Reference,
  notation,
  temperament,
  activeStringIndex,
  lockedStringIndex,
  tunedStringIndices,
  isEditMode,
  onToggleEditMode,
  onSelectString,
  onClearLock,
  onPlayReference,
  onChangeStringMidi,
  onChangeStringCentOffset,
  onAddString,
  onRemoveString,
  onResetTuned,
}) => {
  const total = strings.length;

  return (
    <div className="w-full">
      {/* Toolbar Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium text-slate-800 dark:text-slate-200">
            Strings ({total})
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {lockedStringIndex !== null
              ? `Locked to String ${total - lockedStringIndex}`
              : 'Auto-detecting string'}
          </span>
          {capoFret > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-600 dark:text-amber-400 font-medium">
                Capo Fret {capoFret}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {lockedStringIndex !== null && (
            <button
              type="button"
              onClick={onClearLock}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Unlock className="w-3.5 h-3.5" />
              Auto Detect
            </button>
          )}
          {tunedStringIndices.size > 0 && (
            <button
              type="button"
              onClick={onResetTuned}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              title="Reset tuned string checkmarks"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear Tuned
            </button>
          )}
          <button
            type="button"
            onClick={onToggleEditMode}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
              isEditMode
                ? 'bg-amber-500 text-slate-950 border-amber-500'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            {isEditMode ? 'Done Editing' : 'Customize Strings'}
          </button>
        </div>
      </div>

      {/* String Pegs Grid (low-to-high left-to-right, matching looking down at guitar neck / bridge) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fit,minmax(118px,1fr))] gap-2.5">
        {strings.map((cfg, idx) => {
          const stringNumber = total - idx; // e.g., 6 down to 1
          const effectiveMidi = cfg.midi + capoFret;
          const centOffset = getEffectiveCentOffset(cfg, idx, total, temperament);
          const targetFreq = midiToFrequency(effectiveMidi, a4Reference, centOffset);
          const noteLabel = formatNoteName(effectiveMidi, notation, true);
          const openNoteLabel = formatNoteName(cfg.midi, notation, true);

          const isActive = activeStringIndex === idx;
          const isLocked = lockedStringIndex === idx;
          const isTuned = tunedStringIndices.has(idx);
          const isWound = idx < Math.ceil(total * 0.65);

          return (
            <div
              key={cfg.id}
              className={`relative flex flex-col justify-between p-3 rounded-lg border transition-colors ${
                isLocked
                  ? 'border-amber-500 bg-amber-500/10 dark:bg-amber-500/10'
                  : isActive
                  ? 'border-slate-400 dark:border-slate-500 bg-slate-100/80 dark:bg-slate-800/70'
                  : isTuned
                  ? 'border-emerald-500/50 bg-emerald-500/5'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111621]'
              }`}
            >
              {/* Top Row: String Number & Status */}
              <div className="flex items-center justify-between gap-1 mb-2">
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Str {stringNumber}
                </span>
                <div className="flex items-center gap-1">
                  {isLocked && (
                    <Lock className="w-3 h-3 text-amber-500" aria-label="Target locked" />
                  )}
                  {isTuned && (
                    <Check className="w-3.5 h-3.5 text-emerald-500" aria-label="In tune" />
                  )}
                </div>
              </div>

              {/* Acoustic String Visual Wire */}
              <div className="w-full py-1.5 flex items-center" aria-hidden="true">
                <div
                  className={`w-full rounded-full ${
                    isWound
                      ? 'bg-gradient-to-r from-amber-700/80 via-amber-500/90 to-amber-700/80'
                      : 'bg-gradient-to-r from-slate-400 via-slate-200 to-slate-400'
                  }`}
                  style={{
                    height: `${Math.max(1.5, 4 - (idx / Math.max(1, total - 1)) * 2.5)}px`,
                  }}
                />
              </div>

              {/* Main Clickable Note Target */}
              <button
                type="button"
                onClick={() => onSelectString(idx)}
                className="my-1.5 text-left group cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 rounded"
                title={isLocked ? 'Click to unlock auto-detection' : `Click to lock target to ${noteLabel}`}
              >
                <div className="flex items-baseline justify-between">
                  <span
                    className={`text-xl font-bold font-mono tabular-nums ${
                      isLocked
                        ? 'text-amber-600 dark:text-amber-400'
                        : isTuned
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-slate-100 group-hover:text-amber-500'
                    }`}
                  >
                    {noteLabel}
                  </span>
                  {capoFret > 0 && (
                    <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
                      ({openNoteLabel})
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {targetFreq.toFixed(1)} Hz
                  {centOffset !== 0 && (
                    <span className="ml-1 text-amber-600 dark:text-amber-400">
                      {centOffset > 0 ? `+${centOffset}` : centOffset}¢
                    </span>
                  )}
                </div>
              </button>

              {/* Bottom Actions: Play Tone + Custom Pitch Edit */}
              {!isEditMode ? (
                <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => onPlayReference(targetFreq)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
                    title={`Play reference pitch for ${noteLabel}`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Tone
                  </button>
                  {cfg.gauge && (
                    <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
                      {cfg.gauge}
                    </span>
                  )}
                </div>
              ) : (
                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/80 flex flex-col gap-2">
                  {/* Semitone Stepper */}
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => onChangeStringMidi(idx, -1)}
                      disabled={cfg.midi <= 24}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                      aria-label={`Lower string ${stringNumber} by one semitone`}
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Semitone
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeStringMidi(idx, 1)}
                      disabled={cfg.midi >= 84}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                      aria-label={`Raise string ${stringNumber} by one semitone`}
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Per-string cent offset slider when Custom temperament is active */}
                  {temperament === 'custom' && (
                    <div>
                      <div className="flex justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        <span>Offset</span>
                        <span>{cfg.centOffset > 0 ? `+${cfg.centOffset}` : cfg.centOffset}¢</span>
                      </div>
                      <input
                        type="range"
                        min={-25}
                        max={25}
                        step={1}
                        value={cfg.centOffset}
                        onChange={(e) => onChangeStringCentOffset(idx, Number(e.target.value))}
                        className="instrument-slider w-full mt-1"
                        aria-label={`Custom cent offset for string ${stringNumber}`}
                      />
                    </div>
                  )}

                  {total > 4 && (
                    <button
                      type="button"
                      onClick={() => onRemoveString(idx)}
                      className="text-[11px] text-rose-500 hover:text-rose-400 text-left cursor-pointer"
                    >
                      Remove string
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {isEditMode && total < 8 && (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={onAddString}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-500 hover:text-amber-500 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add String ({total}/8)
          </button>
        </div>
      )}
    </div>
  );
};
