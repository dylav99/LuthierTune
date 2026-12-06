import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Mic, MicOff } from 'lucide-react';
import { referenceTonePlayer } from './audio/toneGenerator';
import { AcousticSpectrumTray } from './components/AcousticSpectrumTray';
import { AiGuitarTutor } from './components/AiGuitarTutor';
import { ControlSidebar } from './components/ControlSidebar';
import { HeadstockStringRack } from './components/HeadstockStringRack';
import { TunerMeter } from './components/TunerMeter';
import { VirtualFretboard } from './components/VirtualFretboard';
import { BEGINNER_CHORDS } from './data/guitarStyles';
import { BUILTIN_TUNINGS, DEFAULT_TUNER_SETTINGS } from './data/tuningPresets';
import { useAudioTuner } from './hooks/useAudioTuner';
import { usePersistentState } from './hooks/usePersistentState';
import { ChordVoicing, GuitarStringConfig, TunerSettings, TuningPreset } from './types/tuner';
import { formatNoteName, matchFrequencyChromatic, matchFrequencyToStrings } from './utils/musicTheory';

type WorkspaceView = 'studio' | 'tuner' | 'fretboard' | 'tutor';

export default function App() {
  const [settings, setSettings] = usePersistentState<TunerSettings>(
    'luthiertune.settings.v1',
    DEFAULT_TUNER_SETTINGS
  );
  const [customPresets, setCustomPresets] = usePersistentState<TuningPreset[]>(
    'luthiertune.customPresets.v1',
    []
  );
  const [activePresetId, setActivePresetId] = usePersistentState<string>(
    'luthiertune.activePresetId.v1',
    'standard'
  );
  const [currentStrings, setCurrentStrings] = usePersistentState<GuitarStringConfig[]>(
    'luthiertune.currentStrings.v1',
    BUILTIN_TUNINGS[0].strings
  );

  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>('studio');
  const [lockedStringIndex, setLockedStringIndex] = useState<number | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [tunedStringIndices, setTunedStringIndices] = useState<Set<number>>(new Set());
  const [centHistory, setCentHistory] = useState<number[]>([]);
  const [selectedChord, setSelectedChord] = useState<ChordVoicing | null>(BEGINNER_CHORDS[2]); // Default C Major
  const [tutorPromptRequest, setTutorPromptRequest] = useState<{
    id: number;
    prompt: string;
  } | null>(null);

  const allPresets = useMemo(
    () => [...BUILTIN_TUNINGS, ...customPresets],
    [customPresets]
  );

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  const updateSetting = useCallback(
    <K extends keyof TunerSettings>(key: K, value: TunerSettings[K]) => {
      setSettings((prev) => ({ ...prev, [key]: value }));
    },
    [setSettings]
  );

  const {
    isListening,
    error,
    devices,
    sampleRate,
    frame,
    startListening,
    stopListening,
  } = useAudioTuner({
    noiseGateDb: settings.noiseGateDb,
    damping: settings.damping,
    rawAudioInput: settings.rawAudioInput,
    selectedDeviceId: settings.selectedDeviceId,
  });

  // Match detected pitch to current strings & capo (or full chromatic)
  const activeMatch = useMemo(() => {
    if (!isListening || frame.smoothedFrequency === null) return null;
    if (settings.chromaticMode && lockedStringIndex === null) {
      return matchFrequencyChromatic(
        frame.smoothedFrequency,
        settings.a4Reference,
        settings.toleranceCents
      );
    }
    return matchFrequencyToStrings(
      frame.smoothedFrequency,
      currentStrings,
      settings.capoFret,
      settings.a4Reference,
      settings.temperament,
      settings.toleranceCents,
      lockedStringIndex
    );
  }, [
    isListening,
    frame.smoothedFrequency,
    currentStrings,
    settings.chromaticMode,
    settings.capoFret,
    settings.a4Reference,
    settings.temperament,
    settings.toleranceCents,
    lockedStringIndex,
  ]);

  // Update cent history trace when signal is active
  useEffect(() => {
    if (activeMatch) {
      setCentHistory((prev) => {
        const next = [...prev, activeMatch.centsOff];
        return next.length > 90 ? next.slice(next.length - 90) : next;
      });
    }
  }, [activeMatch]);

  // Track sustained in-tune lock (~550ms) to mark string tuned & optionally play chime
  const inTuneHoldRef = useRef<{ index: number; since: number; chimed: boolean } | null>(null);
  useEffect(() => {
    if (!activeMatch || !activeMatch.inTune) {
      inTuneHoldRef.current = null;
      return;
    }
    const now = performance.now();
    if (!inTuneHoldRef.current || inTuneHoldRef.current.index !== activeMatch.stringIndex) {
      inTuneHoldRef.current = { index: activeMatch.stringIndex, since: now, chimed: false };
      return;
    }
    if (now - inTuneHoldRef.current.since >= 550) {
      if (activeMatch.stringIndex >= 0) {
        setTunedStringIndices((prev) => {
          if (prev.has(activeMatch.stringIndex)) return prev;
          const next = new Set(prev);
          next.add(activeMatch.stringIndex);
          return next;
        });
      }
      if (settings.inTuneChime && !inTuneHoldRef.current.chimed) {
        inTuneHoldRef.current.chimed = true;
        referenceTonePlayer.playInTuneChime();
      }
    }
  }, [activeMatch, settings.inTuneChime]);

  const handleSelectPreset = (presetId: string) => {
    const found = allPresets.find((p) => p.id === presetId);
    if (!found) return;
    setActivePresetId(found.id);
    setCurrentStrings(found.strings.map((s) => ({ ...s })));
    setLockedStringIndex(null);
    setTunedStringIndices(new Set());
  };

  const handleSaveCustomPreset = (name: string) => {
    const newId = `custom-${Date.now()}`;
    const newPreset: TuningPreset = {
      id: newId,
      name,
      category: 'Custom',
      description: `Custom ${currentStrings.length}-string tuning (${currentStrings
        .map((s) => formatNoteName(s.midi, settings.notation, true))
        .join(' ')})`,
      strings: currentStrings.map((s) => ({ ...s })),
      isCustom: true,
    };
    setCustomPresets((prev) => [...prev, newPreset]);
    setActivePresetId(newId);
  };

  const handleDeleteCustomPreset = (presetId: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== presetId));
    if (activePresetId === presetId) {
      handleSelectPreset('standard');
    }
  };

  const handleSelectString = (idx: number) => {
    setLockedStringIndex((prev) => (prev === idx ? null : idx));
  };

  const handleChangeStringMidi = (idx: number, delta: number) => {
    setCurrentStrings((prev) =>
      prev.map((s, i) =>
        i === idx ? { ...s, midi: Math.max(24, Math.min(84, s.midi + delta)) } : s
      )
    );
    setTunedStringIndices(new Set());
  };

  const handleChangeStringCentOffset = (idx: number, centOffset: number) => {
    setCurrentStrings((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, centOffset } : s))
    );
  };

  const handleAddString = () => {
    if (currentStrings.length >= 8) return;
    const lowest = currentStrings[0]?.midi ?? 40;
    const newMidi = Math.max(24, lowest - 5);
    setCurrentStrings((prev) => [
      { id: `s-${Date.now()}`, midi: newMidi, centOffset: 0 },
      ...prev,
    ]);
    setLockedStringIndex(null);
  };

  const handleRemoveString = (idx: number) => {
    if (currentStrings.length <= 4) return;
    setCurrentStrings((prev) => prev.filter((_, i) => i !== idx));
    setLockedStringIndex(null);
    setTunedStringIndices(new Set());
  };

  const handleAskTutorAboutChord = (chordName: string) => {
    setTutorPromptRequest({
      id: Date.now(),
      prompt: `Teach me how to finger and play ${chordName} cleanly as a beginner, including common buzz mistakes to avoid.`,
    });
    if (workspaceView === 'fretboard' || workspaceView === 'tuner') {
      setWorkspaceView('tutor');
    }
  };

  const activePreset = allPresets.find((p) => p.id === activePresetId);
  const isDirtyCustom = Boolean(
    activePreset &&
      JSON.stringify(activePreset.strings.map((s) => s.midi)) !==
        JSON.stringify(currentStrings.map((s) => s.midi))
  );

  // Reset tuned markers when capo changes
  useEffect(() => {
    setTunedStringIndices(new Set());
  }, [settings.capoFret]);

  const showTunerWorkspace = workspaceView === 'studio' || workspaceView === 'tuner';
  const showFretboard = workspaceView === 'studio' || workspaceView === 'fretboard' || workspaceView === 'tutor';
  const showTutor = workspaceView === 'studio' || workspaceView === 'tutor';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#0B0E14] dark:text-slate-100">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0B0E14]/90 backdrop-blur-xs sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single text wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setWorkspaceView('studio');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            LuthierTune
          </a>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav
            aria-label="Tuner workspace views"
            className="flex items-center gap-4 sm:gap-6 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400 overflow-x-auto"
          >
            {(
              [
                { id: 'studio', label: 'Studio' },
                { id: 'tuner', label: 'Tuner' },
                { id: 'fretboard', label: 'Fretboard' },
                { id: 'tutor', label: 'AI Tutor' },
              ] as Array<{ id: WorkspaceView; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setWorkspaceView(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  workspaceView === item.id
                    ? 'border-amber-500 text-slate-900 dark:text-slate-100'
                    : 'border-transparent hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={isListening ? stopListening : startListening}
              className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isListening
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/40 hover:bg-rose-500/25'
                  : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Stop Microphone</span>
                  <span className="sm:hidden">Stop Mic</span>
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Start Microphone</span>
                  <span className="sm:hidden">Start Mic</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
        {/* Error Banner if mic blocked / unavailable */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-sm"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Tuner Console Section */}
        {showTunerWorkspace && (
          <div className="flex flex-col lg:flex-row gap-6 items-start">
            {/* Left Customization & Calibration Console */}
            <ControlSidebar
              settings={settings}
              onUpdateSettings={updateSetting}
              allPresets={allPresets}
              activePresetId={activePresetId}
              isDirtyCustom={isDirtyCustom}
              onSelectPreset={handleSelectPreset}
              onSaveCustomPreset={handleSaveCustomPreset}
              onDeleteCustomPreset={handleDeleteCustomPreset}
              devices={devices}
              activeSection="all"
            />

            {/* Primary Tuner Viewport Stage */}
            <section className="flex-1 w-full min-w-0 flex flex-col gap-6">
              {/* Focal Anchor: Precision Pitch Meter Card */}
              <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111621]">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {settings.chromaticMode && lockedStringIndex === null
                        ? 'Chromatic Tuner'
                        : activePreset?.name ?? 'Custom Tuning'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      A4 = {settings.a4Reference.toFixed(1)} Hz
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {settings.chromaticMode && lockedStringIndex === null
                        ? '12-Tone Chromatic'
                        : settings.temperament === 'equal'
                        ? 'Equal Temperament'
                        : settings.temperament === 'acoustic-sweetened'
                        ? 'Acoustic Sweetened'
                        : 'Custom Cent Offsets'}
                    </span>
                  </div>
                  <div className="font-mono tabular-nums">
                    Tuned {tunedStringIndices.size}/{currentStrings.length}
                  </div>
                </div>

                <TunerMeter
                  isListening={isListening}
                  detectedFrequency={frame.smoothedFrequency}
                  match={activeMatch}
                  meterStyle={settings.meterStyle}
                  toleranceCents={settings.toleranceCents}
                  notation={settings.notation}
                  showFrequency={settings.showFrequency}
                  onStartMic={startListening}
                  centHistory={centHistory}
                />

                {settings.showSpectrum && (
                  <AcousticSpectrumTray
                    isListening={isListening}
                    waveform={frame.waveform}
                    spectrum={frame.spectrum}
                    rmsDb={frame.rmsDb}
                    noiseGateDb={settings.noiseGateDb}
                    clarity={frame.clarity}
                    sampleRate={sampleRate}
                  />
                )}
              </div>

              {/* Interactive Acoustic Headstock / String Rack */}
              <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111621]">
                <HeadstockStringRack
                  strings={currentStrings}
                  capoFret={settings.capoFret}
                  a4Reference={settings.a4Reference}
                  notation={settings.notation}
                  temperament={settings.temperament}
                  activeStringIndex={activeMatch?.stringIndex ?? null}
                  lockedStringIndex={lockedStringIndex}
                  tunedStringIndices={tunedStringIndices}
                  isEditMode={isEditMode}
                  onToggleEditMode={() => setIsEditMode((v) => !v)}
                  onSelectString={handleSelectString}
                  onClearLock={() => setLockedStringIndex(null)}
                  onPlayReference={(freq) =>
                    referenceTonePlayer.playPluckedNote(freq, 2.4, settings.guitarStyle)
                  }
                  onChangeStringMidi={handleChangeStringMidi}
                  onChangeStringCentOffset={handleChangeStringCentOffset}
                  onAddString={handleAddString}
                  onRemoveString={handleRemoveString}
                  onResetTuned={() => setTunedStringIndices(new Set())}
                />
              </div>
            </section>
          </div>
        )}

        {/* Virtual Fretboard & Guitar Styles */}
        {showFretboard && (
          <VirtualFretboard
            strings={currentStrings}
            capoFret={settings.capoFret}
            a4Reference={settings.a4Reference}
            notation={settings.notation}
            temperament={settings.temperament}
            guitarStyle={settings.guitarStyle}
            selectedChord={selectedChord}
            onSelectChord={setSelectedChord}
            onChangeGuitarStyle={(style) => updateSetting('guitarStyle', style)}
            isListening={isListening}
            detectedFrequency={frame.smoothedFrequency}
            toleranceCents={settings.toleranceCents}
            onAskTutorAboutChord={handleAskTutorAboutChord}
          />
        )}

        {/* AI Guitar Tutor */}
        {showTutor && (
          <AiGuitarTutor
            strings={currentStrings}
            tuningName={activePreset?.name ?? 'Custom Tuning'}
            capoFret={settings.capoFret}
            notation={settings.notation}
            guitarStyle={settings.guitarStyle}
            selectedChord={selectedChord}
            onApplyChordToFretboard={(chord) => setSelectedChord(chord)}
            externalPromptRequest={tutorPromptRequest}
          />
        )}
      </main>
    </div>
  );
}
