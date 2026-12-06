import React, { useEffect, useRef } from 'react';
import { ArrowDown, ArrowUp, Check, Mic } from 'lucide-react';
import { ActiveStringMatch, MeterStyle, NotationStyle } from '../types/tuner';
import { formatNoteParts } from '../utils/musicTheory';

interface TunerMeterProps {
  isListening: boolean;
  detectedFrequency: number | null;
  match: ActiveStringMatch | null;
  meterStyle: MeterStyle;
  toleranceCents: number;
  notation: NotationStyle;
  showFrequency: boolean;
  onStartMic: () => void;
  centHistory: number[];
}

export const TunerMeter: React.FC<TunerMeterProps> = ({
  isListening,
  detectedFrequency,
  match,
  meterStyle,
  toleranceCents,
  notation,
  showFrequency,
  onStartMic,
  centHistory,
}) => {
  const hasSignal = isListening && detectedFrequency !== null && match !== null;
  const rawCents = hasSignal ? match.centsOff : 0;
  const clampedCents = Math.max(-50, Math.min(50, rawCents));
  const inTune = hasSignal && match.inTune;
  const isFlat = hasSignal && !inTune && rawCents < 0;
  const isSharp = hasSignal && !inTune && rawCents > 0;

  const noteParts = match ? formatNoteParts(match.targetMidi, notation) : null;

  // Needle angle: -50 cents -> -54 deg, 0 cents -> 0 deg, +50 cents -> +54 deg
  const needleAngle = hasSignal ? (clampedCents / 50) * 54 : 0;

  // Strobe phase animation
  const strobeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const strobePhaseRef = useRef(0);
  const centsRef = useRef(rawCents);
  const hasSignalRef = useRef(hasSignal);
  const inTuneRef = useRef(inTune);
  centsRef.current = rawCents;
  hasSignalRef.current = hasSignal;
  inTuneRef.current = inTune;

  useEffect(() => {
    if (meterStyle !== 'strobe') return;
    let rafId = 0;
    let lastTime = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const canvas = strobeCanvasRef.current;
      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
          canvas.width = Math.round(rect.width * dpr);
          canvas.height = Math.round(rect.height * dpr);
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          const w = rect.width;
          const h = rect.height;
          ctx.clearRect(0, 0, w, h);

          if (hasSignalRef.current) {
            // Speed proportional to cents off; 0 when within +/- 0.4 cents
            const effectiveCents = Math.abs(centsRef.current) < 0.4 ? 0 : centsRef.current;
            strobePhaseRef.current += effectiveCents * dt * 0.45;
          }

          const isDark = document.documentElement.classList.contains('dark');
          const trackBg = isDark ? 'rgba(30, 41, 59, 0.7)' : 'rgba(226, 232, 240, 0.9)';
          const activeColor = !hasSignalRef.current
            ? isDark
              ? 'rgba(100, 116, 139, 0.25)'
              : 'rgba(148, 163, 184, 0.35)'
            : inTuneRef.current
            ? '#10b981'
            : '#f59e0b';

          const bands = [
            { y: 12, height: 18, segments: 12, speedMult: 1 },
            { y: 38, height: 22, segments: 16, speedMult: 0.65 },
            { y: 68, height: 14, segments: 24, speedMult: 0.4 },
          ];

          for (const band of bands) {
            ctx.fillStyle = trackBg;
            ctx.beginPath();
            ctx.roundRect(0, band.y, w, band.height, 4);
            ctx.fill();

            ctx.save();
            ctx.beginPath();
            ctx.roundRect(0, band.y, w, band.height, 4);
            ctx.clip();

            const segWidth = w / band.segments;
            const offset = ((strobePhaseRef.current * band.speedMult * segWidth) % (segWidth * 2) + segWidth * 2) % (segWidth * 2);

            ctx.fillStyle = activeColor;
            for (let x = -segWidth * 2 + offset; x < w + segWidth * 2; x += segWidth * 2) {
              ctx.fillRect(x, band.y, segWidth * 0.92, band.height);
            }
            ctx.restore();
          }

          // Center reference reticle
          ctx.strokeStyle = isDark ? 'rgba(248, 250, 252, 0.6)' : 'rgba(15, 23, 42, 0.6)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(w / 2, 4);
          ctx.lineTo(w / 2, h - 4);
          ctx.stroke();

          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [meterStyle]);

  // Tolerance arc helper for SVG dial
  const tolAngle = (toleranceCents / 50) * 54;
  const cx = 180;
  const cy = 180;
  const arcR = 136;

  const polarToCartesian = (angleDeg: number, r: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  };

  const describeArc = (startAngle: number, endAngle: number, r: number) => {
    const start = polarToCartesian(endAngle, r);
    const end = polarToCartesian(startAngle, r);
    const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
    return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
  };

  // Generate tick marks every 5 cents (-50 to +50)
  const ticks = Array.from({ length: 21 }, (_, idx) => {
    const cents = -50 + idx * 5;
    const angle = (cents / 50) * 54;
    const isMajor = cents % 25 === 0;
    const isMedium = cents % 10 === 0;
    const outer = polarToCartesian(angle, 146);
    const inner = polarToCartesian(angle, isMajor ? 124 : isMedium ? 131 : 137);
    const labelPos = polarToCartesian(angle, 108);
    return { cents, angle, isMajor, isMedium, outer, inner, labelPos };
  });

  return (
    <div className="flex flex-col items-center justify-between w-full">
      {/* Status Banner: Explicit Text + Icon + Color */}
      <div className="flex items-center justify-between w-full mb-3">
        <div className="flex items-center gap-2 text-xs font-medium">
          {!isListening ? (
            <span className="text-slate-500 dark:text-slate-400">Microphone standby</span>
          ) : !hasSignal ? (
            <span className="text-slate-500 dark:text-slate-400">Listening · Pluck an acoustic string</span>
          ) : inTune ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
              <Check className="w-3.5 h-3.5" />
              In Tune (within ±{toleranceCents}¢)
            </span>
          ) : isFlat ? (
            <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-semibold">
              <ArrowUp className="w-3.5 h-3.5" />
              Flat · Tighten tuning peg
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-semibold">
              <ArrowDown className="w-3.5 h-3.5" />
              Sharp · Loosen tuning peg
            </span>
          )}
        </div>

        <div className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
          {hasSignal ? (
            <span>
              {rawCents > 0 ? '+' : ''}
              {rawCents.toFixed(1)} ¢
            </span>
          ) : (
            <span>--.- ¢</span>
          )}
        </div>
      </div>

      {/* Meter Display Stage */}
      {meterStyle === 'needle' && (
        <div className="relative w-full max-w-[380px] aspect-[360/200] flex items-center justify-center">
          <svg
            viewBox="0 0 360 198"
            className="w-full h-full overflow-visible"
            aria-label="Analog pitch needle gauge"
          >
            {/* Base scale arc */}
            <path
              d={describeArc(-54, 54, arcR)}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="text-slate-300 dark:text-slate-700"
            />

            {/* Calibrated In-Tune Tolerance Zone */}
            <path
              d={describeArc(-tolAngle, tolAngle, arcR)}
              fill="none"
              stroke="currentColor"
              strokeWidth="6"
              strokeLinecap="round"
              className={
                inTune
                  ? 'text-emerald-500'
                  : 'text-emerald-500/35 dark:text-emerald-400/30'
              }
            />

            {/* Flat / Sharp directional indicators */}
            <text
              x="44"
              y="72"
              className="fill-slate-400 dark:fill-slate-500 font-mono text-[11px] font-semibold"
              textAnchor="middle"
            >
              ♭ FLAT
            </text>
            <text
              x="316"
              y="72"
              className="fill-slate-400 dark:fill-slate-500 font-mono text-[11px] font-semibold"
              textAnchor="middle"
            >
              SHARP ♯
            </text>

            {/* Tick marks */}
            {ticks.map((t) => (
              <g key={t.cents}>
                <line
                  x1={t.inner.x}
                  y1={t.inner.y}
                  x2={t.outer.x}
                  y2={t.outer.y}
                  stroke="currentColor"
                  strokeWidth={t.cents === 0 ? 2.5 : t.isMajor ? 1.75 : 1}
                  className={
                    t.cents === 0
                      ? inTune
                        ? 'text-emerald-500'
                        : 'text-slate-700 dark:text-slate-200'
                      : t.isMajor
                      ? 'text-slate-500 dark:text-slate-400'
                      : 'text-slate-300 dark:text-slate-700'
                  }
                />
                {t.isMajor && (
                  <text
                    x={t.labelPos.x}
                    y={t.labelPos.y + 3}
                    textAnchor="middle"
                    className="fill-slate-400 dark:fill-slate-500 font-mono text-[10px]"
                  >
                    {t.cents > 0 ? `+${t.cents}` : t.cents}
                  </text>
                )}
              </g>
            ))}

            {/* Needle Arm */}
            <g
              style={{
                transform: `rotate(${needleAngle}deg)`,
                transformOrigin: `${cx}px ${cy}px`,
                transition: 'transform 75ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <line
                x1={cx}
                y1={cy}
                x2={cx}
                y2={cy - 138}
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                className={
                  !hasSignal
                    ? 'text-slate-400 dark:text-slate-600'
                    : inTune
                    ? 'text-emerald-500'
                    : isFlat
                    ? 'text-amber-500'
                    : 'text-rose-500'
                }
              />
              <circle
                cx={cx}
                cy={cy - 138}
                r="3.5"
                className={
                  !hasSignal
                    ? 'fill-slate-400 dark:fill-slate-600'
                    : inTune
                    ? 'fill-emerald-500'
                    : isFlat
                    ? 'fill-amber-500'
                    : 'fill-rose-500'
                }
              />
            </g>

            {/* Pivot Hub */}
            <circle
              cx={cx}
              cy={cy}
              r="9"
              className="fill-slate-900 dark:fill-slate-100"
            />
            <circle
              cx={cx}
              cy={cy}
              r="4"
              className="fill-amber-500"
            />
          </svg>
        </div>
      )}

      {meterStyle === 'strobe' && (
        <div className="w-full max-w-[440px] py-4">
          <canvas
            ref={strobeCanvasRef}
            className="w-full h-[96px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/60"
          />
          <div className="flex justify-between mt-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
            <span>← Drift Left (Flat)</span>
            <span>Locked Still = In Tune</span>
            <span>Drift Right (Sharp) →</span>
          </div>
        </div>
      )}

      {meterStyle === 'trace' && (
        <div className="w-full max-w-[460px] py-3">
          <CentTraceGraph
            centHistory={centHistory}
            toleranceCents={toleranceCents}
            hasSignal={hasSignal}
          />
          <div className="flex justify-between mt-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
            <span>-50¢</span>
            <span>0¢ Target (±{toleranceCents}¢ band)</span>
            <span>+50¢</span>
          </div>
        </div>
      )}

      {/* Primary Note & Frequency Readout */}
      <div className="mt-2 flex flex-col items-center">
        {!isListening ? (
          <button
            type="button"
            onClick={onStartMic}
            className="mt-2 inline-flex items-center gap-2.5 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Mic className="w-4 h-4" />
            Enable Microphone to Tune
          </button>
        ) : (
          <>
            <div className="flex items-baseline gap-1.5">
              {noteParts ? (
                <>
                  <span
                    className={`text-6xl font-bold tracking-tight font-mono tabular-nums transition-colors ${
                      !hasSignal
                        ? 'text-slate-400 dark:text-slate-600'
                        : inTune
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-slate-50'
                    }`}
                  >
                    {noteParts.letter}
                    {noteParts.accidental && (
                      <span className="text-4xl align-top ml-0.5">{noteParts.accidental}</span>
                    )}
                  </span>
                  <span className="text-2xl font-mono font-medium text-slate-400 dark:text-slate-500">
                    {noteParts.octave}
                  </span>
                </>
              ) : (
                <span className="text-6xl font-bold font-mono text-slate-300 dark:text-slate-700">
                  --
                </span>
              )}
            </div>

            {showFrequency && (
              <div className="mt-1.5 flex items-center gap-3 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                <span>
                  Detected:{' '}
                  <strong className="text-slate-700 dark:text-slate-200 font-semibold">
                    {hasSignal && detectedFrequency ? `${detectedFrequency.toFixed(2)} Hz` : '---.-- Hz'}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Target:{' '}
                  <strong className="text-slate-700 dark:text-slate-200 font-semibold">
                    {match ? `${match.targetFrequency.toFixed(2)} Hz` : '---.-- Hz'}
                  </strong>
                </span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

interface CentTraceGraphProps {
  centHistory: number[];
  toleranceCents: number;
  hasSignal: boolean;
}

const CentTraceGraph: React.FC<CentTraceGraphProps> = ({
  centHistory,
  toleranceCents,
  hasSignal,
}) => {
  const width = 440;
  const height = 112;
  const midY = height / 2;
  const tolPx = (toleranceCents / 50) * (height / 2);

  const points = centHistory.map((c, idx) => {
    const x = centHistory.length > 1 ? (idx / (centHistory.length - 1)) * width : width;
    const clamped = Math.max(-50, Math.min(50, c));
    const y = midY - (clamped / 50) * (height / 2 - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-[112px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/70"
      aria-label="Cent stability trace over time"
    >
      {/* Tolerance band */}
      <rect
        x={0}
        y={midY - tolPx}
        width={width}
        height={tolPx * 2}
        className="fill-emerald-500/15"
      />
      {/* Zero line */}
      <line
        x1={0}
        y1={midY}
        x2={width}
        y2={midY}
        stroke="currentColor"
        strokeDasharray="4 4"
        className="text-emerald-500/60"
      />
      {/* Trace polyline */}
      {points.length > 1 && (
        <polyline
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={points.join(' ')}
          className={hasSignal ? 'text-amber-500' : 'text-slate-400/50'}
        />
      )}
    </svg>
  );
};
