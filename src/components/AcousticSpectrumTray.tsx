import React, { useEffect, useRef } from 'react';

interface AcousticSpectrumTrayProps {
  isListening: boolean;
  waveform: Float32Array;
  spectrum: Uint8Array;
  rmsDb: number;
  noiseGateDb: number;
  clarity: number;
  sampleRate: number;
}

export const AcousticSpectrumTray: React.FC<AcousticSpectrumTrayProps> = ({
  isListening,
  waveform,
  spectrum,
  rmsDb,
  noiseGateDb,
  clarity,
  sampleRate,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    const w = rect.width;
    const h = rect.height;
    ctx.clearRect(0, 0, w, h);

    const isDark = document.documentElement.classList.contains('dark');

    // Subtle grid baseline
    ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    // Harmonic Spectrum Bars (lower half / background)
    const barCount = 72;
    const barW = w / barCount;
    ctx.fillStyle = isDark ? 'rgba(245, 158, 11, 0.25)' : 'rgba(217, 119, 6, 0.22)';
    for (let i = 0; i < barCount; i++) {
      const mag = isListening ? (spectrum[i] ?? 0) / 255 : 0;
      const barH = mag * (h * 0.85);
      ctx.fillRect(i * barW + 1, h - barH, Math.max(1, barW - 2), barH);
    }

    // Time-domain Waveform
    ctx.strokeStyle = isListening
      ? isDark
        ? '#f59e0b'
        : '#d97706'
      : isDark
      ? 'rgba(100, 116, 139, 0.35)'
      : 'rgba(148, 163, 184, 0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const len = waveform.length;
    for (let i = 0; i < len; i++) {
      const x = (i / (len - 1)) * w;
      const y = h / 2 + (isListening ? waveform[i] : 0) * (h * 1.6);
      const clampedY = Math.max(2, Math.min(h - 2, y));
      if (i === 0) ctx.moveTo(x, clampedY);
      else ctx.lineTo(x, clampedY);
    }
    ctx.stroke();

    ctx.restore();
  }, [isListening, waveform, spectrum]);

  // Map dB (-85 to 0) -> percentage (0 to 100)
  const dbToPct = (db: number) => Math.max(0, Math.min(100, ((db + 85) / 85) * 100));
  const levelPct = isListening ? dbToPct(rmsDb) : 0;
  const gatePct = dbToPct(noiseGateDb);
  const aboveGate = isListening && rmsDb >= noiseGateDb;

  return (
    <div className="border-t border-slate-200 dark:border-slate-800 pt-4 mt-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
      {/* Waveform + Harmonic Spectrum Canvas */}
      <div className="md:col-span-8">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 mb-1.5">
          <span>Waveform & Harmonic Spectrum (0 – 3.0 kHz)</span>
          <span className="tabular-nums">{(sampleRate / 1000).toFixed(1)} kHz</span>
        </div>
        <canvas
          ref={canvasRef}
          className="w-full h-[58px] rounded-md border border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/60"
        />
      </div>

      {/* Input Level & Clarity Readout */}
      <div className="md:col-span-4 flex flex-col gap-2.5">
        <div>
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 mb-1">
            <span>Input Level (Gate {noiseGateDb} dB)</span>
            <span className="tabular-nums">
              {isListening ? `${rmsDb.toFixed(1)} dBFS` : '-- dBFS'}
            </span>
          </div>
          <div className="relative h-2.5 w-full rounded-sm bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-75 ${
                aboveGate ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-600'
              }`}
              style={{ width: `${levelPct}%` }}
            />
            {/* Noise Gate Threshold Line */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-amber-500"
              style={{ left: `${gatePct}%` }}
              title={`Noise gate at ${noiseGateDb} dB`}
            />
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
          <span>Pitch Clarity</span>
          <span className="tabular-nums text-slate-700 dark:text-slate-200 font-medium">
            {isListening ? `${Math.round(clarity * 100)}%` : '0%'}
          </span>
        </div>
      </div>
    </div>
  );
};
