import React, { useState } from 'react';
import { Minus, Moon, Plus, Save, Sun, Trash2 } from 'lucide-react';
import { AudioDeviceOption } from '../hooks/useAudioTuner';
import {
  DampingMode,
  MeterStyle,
  NotationStyle,
  TemperamentId,
  TunerSettings,
  TuningPreset,
} from '../types/tuner';
import { formatNoteName } from '../utils/musicTheory';

interface ControlSidebarProps {
  settings: TunerSettings;
  onUpdateSettings: <K extends keyof TunerSettings>(key: K, value: TunerSettings[K]) => void;
  allPresets: TuningPreset[];
  activePresetId: string;
  isDirtyCustom: boolean;
  onSelectPreset: (presetId: string) => void;
  onSaveCustomPreset: (name: string) => void;
  onDeleteCustomPreset: (presetId: string) => void;
  devices: AudioDeviceOption[];
  activeSection: 'all' | 'strings' | 'calibration' | 'signal';
}

export const ControlSidebar: React.FC<ControlSidebarProps> = ({
  settings,
  onUpdateSettings,
  allPresets,
  activePresetId,
  isDirtyCustom,
  onSelectPreset,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  devices,
  activeSection,
}) => {
  const [newPresetName, setNewPresetName] = useState('');
  const [showSaveInput, setShowSaveInput] = useState(false);

  const activePreset = allPresets.find((p) => p.id === activePresetId);
  const categories = Array.from(new Set(allPresets.map((p) => p.category)));

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPresetName.trim();
    if (!trimmed) return;
    onSaveCustomPreset(trimmed);
    setNewPresetName('');
    setShowSaveInput(false);
  };

  const showStrings = activeSection === 'all' || activeSection === 'strings';
  const showCalibration = activeSection === 'all' || activeSection === 'calibration';
  const showSignal = activeSection === 'all' || activeSection === 'signal';

  return (
    <aside className="w-full lg:w-[340px] shrink-0 flex flex-col divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#111621]">
      {/* Section 1: Tuning Preset & Capo */}
      {showStrings && (
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Tuning & Capo
            </h2>
            <div className="flex items-center gap-1.5">
              {activePreset?.isCustom && (
                <button
                  type="button"
                  onClick={() => onDeleteCustomPreset(activePreset.id)}
                  className="p-1.5 rounded text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                  title="Delete custom tuning preset"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowSaveInput((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400 hover:text-amber-500 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Preset
              </button>
            </div>
          </div>

          {showSaveInput && (
            <form onSubmit={handleSave} className="flex items-center gap-2">
              <input
                type="text"
                value={newPresetName}
                onChange={(e) => setNewPresetName(e.target.value)}
                placeholder="Custom tuning name..."
                maxLength={32}
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold rounded-md bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap"
              >
                Save
              </button>
            </form>
          )}

          <div>
            <label
              htmlFor="tuning-preset-select"
              className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5"
            >
              Tuning Preset {isDirtyCustom ? '(Modified)' : ''}
            </label>
            <select
              id="tuning-preset-select"
              value={activePresetId}
              onChange={(e) => onSelectPreset(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
            >
              {categories.map((cat) => (
                <optgroup key={cat} label={cat}>
                  {allPresets
                    .filter((p) => p.category === cat)
                    .map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.name} (
                        {preset.strings
                          .map((s) => formatNoteName(s.midi, settings.notation, false))
                          .join(' ')}
                        )
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            {activePreset && (
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {activePreset.description}
              </p>
            )}
          </div>

          {/* Virtual Capo Control */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs text-slate-500 dark:text-slate-400">Virtual Capo</span>
              <span className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {settings.capoFret === 0 ? 'Open (No Capo)' : `Fret ${settings.capoFret}`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onUpdateSettings('capoFret', Math.max(0, settings.capoFret - 1))}
                disabled={settings.capoFret <= 0}
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                aria-label="Decrease capo fret"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={0}
                max={12}
                step={1}
                value={settings.capoFret}
                onChange={(e) => onUpdateSettings('capoFret', Number(e.target.value))}
                className="instrument-slider flex-1"
                aria-label="Virtual capo fret"
              />
              <button
                type="button"
                onClick={() => onUpdateSettings('capoFret', Math.min(12, settings.capoFret + 1))}
                disabled={settings.capoFret >= 12}
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                aria-label="Increase capo fret"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Section 2: Calibration & Temperament */}
      {showCalibration && (
        <div className="p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Calibration & Temperament
          </h2>

          {/* A4 Reference Pitch */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                A4 Concert Pitch
              </span>
              <span className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {settings.a4Reference.toFixed(1)} Hz
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings(
                    'a4Reference',
                    Math.max(415, Number((settings.a4Reference - 0.5).toFixed(1)))
                  )
                }
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Decrease A4 reference pitch"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={415}
                max={466}
                step={0.5}
                value={settings.a4Reference}
                onChange={(e) => onUpdateSettings('a4Reference', Number(e.target.value))}
                className="instrument-slider flex-1"
                aria-label="A4 reference frequency"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings(
                    'a4Reference',
                    Math.min(466, Number((settings.a4Reference + 0.5).toFixed(1)))
                  )
                }
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Increase A4 reference pitch"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-1.5 mt-2">
              {[432, 440, 442, 444].map((hz) => (
                <button
                  key={hz}
                  type="button"
                  onClick={() => onUpdateSettings('a4Reference', hz)}
                  className={`flex-1 py-1 text-[11px] font-mono rounded border transition-colors cursor-pointer ${
                    settings.a4Reference === hz
                      ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                  }`}
                >
                  {hz}
                </button>
              ))}
            </div>
          </div>

          {/* Temperament Mode */}
          <div>
            <span className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">
              Acoustic Temperament
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
              {(
                [
                  { id: 'equal', label: 'Equal' },
                  { id: 'acoustic-sweetened', label: 'Sweetened' },
                  { id: 'custom', label: 'Custom ¢' },
                ] as Array<{ id: TemperamentId; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onUpdateSettings('temperament', item.id)}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    settings.temperament === item.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              {settings.temperament === 'equal'
                ? 'Standard 12-tone equal temperament (0¢ offset).'
                : settings.temperament === 'acoustic-sweetened'
                ? 'Compensates acoustic string stiffness & fret tension (-2¢ to -4¢).'
                : 'Enable Customize Strings to adjust individual cent offsets.'}
            </p>
          </div>

          {/* Detection Mode */}
          <div>
            <span className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">
              Detection Mode
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => onUpdateSettings('chromaticMode', false)}
                className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  !settings.chromaticMode
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Guitar Strings
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings('chromaticMode', true)}
                className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  settings.chromaticMode
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Chromatic
              </button>
            </div>
          </div>

          {/* In-Tune Tolerance */}
          <div>
            <span className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">
              In-Tune Tolerance
            </span>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
              {[1, 3, 5, 10].map((tol) => (
                <button
                  key={tol}
                  type="button"
                  onClick={() => onUpdateSettings('toleranceCents', tol)}
                  className={`py-1.5 text-xs font-mono rounded-md transition-colors cursor-pointer ${
                    settings.toleranceCents === tol
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  ±{tol}¢
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Section 3: Signal Processing & Display */}
      {showSignal && (
        <div className="p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Microphone & Display
          </h2>

          {/* Mic Device Picker */}
          {devices.length > 0 && (
            <div>
              <label
                htmlFor="mic-device-select"
                className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5"
              >
                Input Device
              </label>
              <select
                id="mic-device-select"
                value={settings.selectedDeviceId}
                onChange={(e) => onUpdateSettings('selectedDeviceId', e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
              >
                <option value="default">System Default Microphone</option>
                {devices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Noise Gate */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Noise Gate Threshold
              </span>
              <span className="text-xs font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {settings.noiseGateDb} dB
              </span>
            </div>
            <input
              type="range"
              min={-70}
              max={-20}
              step={1}
              value={settings.noiseGateDb}
              onChange={(e) => onUpdateSettings('noiseGateDb', Number(e.target.value))}
              className="instrument-slider w-full"
              aria-label="Noise gate threshold in decibels"
            />
          </div>

          {/* Needle Damping */}
          <div>
            <span className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">
              Needle Response
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
              {(
                [
                  { id: 'fast', label: 'Fast' },
                  { id: 'balanced', label: 'Balanced' },
                  { id: 'smooth', label: 'Smooth' },
                ] as Array<{ id: DampingMode; label: string }>
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onUpdateSettings('damping', mode.id)}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    settings.damping === mode.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          {/* Meter Visual Mode */}
          <div>
            <span className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">
              Meter Style
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
              {(
                [
                  { id: 'needle', label: 'Needle' },
                  { id: 'strobe', label: 'Strobe' },
                  { id: 'trace', label: 'Trace' },
                ] as Array<{ id: MeterStyle; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdateSettings('meterStyle', m.id)}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    settings.meterStyle === m.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Notation Format */}
          <div>
            <span className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">
              Note Notation
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
              {(
                [
                  { id: 'sharps', label: 'Sharps (♯)' },
                  { id: 'flats', label: 'Flats (♭)' },
                  { id: 'solfege', label: 'Solfège' },
                ] as Array<{ id: NotationStyle; label: string }>
              ).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => onUpdateSettings('notation', n.id)}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    settings.notation === n.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {n.label}
                </button>
              ))}
            </div>
          </div>

          {/* Toggle Switches */}
          <div className="space-y-2.5 pt-1">
            <ToggleRow
              label="Raw Acoustic Input (Disable AGC/NR)"
              checked={settings.rawAudioInput}
              onChange={(v) => onUpdateSettings('rawAudioInput', v)}
            />
            <ToggleRow
              label="Play Chime When In Tune"
              checked={settings.inTuneChime}
              onChange={(v) => onUpdateSettings('inTuneChime', v)}
            />
            <ToggleRow
              label="Show Frequency & Target Hz"
              checked={settings.showFrequency}
              onChange={(v) => onUpdateSettings('showFrequency', v)}
            />
            <ToggleRow
              label="Show Harmonic Spectrum Tray"
              checked={settings.showSpectrum}
              onChange={(v) => onUpdateSettings('showSpectrum', v)}
            />
          </div>

          {/* Appearance Theme Switch */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">Appearance</span>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => onUpdateSettings('theme', 'light')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  settings.theme === 'light'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                Light
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings('theme', 'dark')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  settings.theme === 'dark'
                    ? 'bg-slate-800 text-slate-100 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                Dark
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};

interface ToggleRowProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, checked, onChange }) => (
  <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
    <span className="text-xs text-slate-700 dark:text-slate-300">{label}</span>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border transition-colors cursor-pointer ${
        checked
          ? 'bg-amber-500 border-amber-500'
          : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0.5'
        } mt-[1px]`}
      />
    </button>
  </label>
);
