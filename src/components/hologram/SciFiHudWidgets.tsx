import React from 'react';

interface HoloCornerFrameProps {
  title?: string;
  badge?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Sci-fi translucent holographic HUD card with crisp cyan corner L-brackets
 * and glowing telemetry header bar.
 */
export const HoloCornerFrame: React.FC<HoloCornerFrameProps> = ({
  title,
  badge,
  className = '',
  children,
}) => (
  <div className={`relative holo-panel-glass rounded-xl p-3.5 ${className}`}>
    {/* Glowing cyan corner targeting L-brackets */}
    <span className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-cyan-300/80 rounded-tl-md" />
    <span className="pointer-events-none absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-cyan-300/80 rounded-tr-md" />
    <span className="pointer-events-none absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-cyan-300/80 rounded-bl-md" />
    <span className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-cyan-300/80 rounded-br-md" />

    {(title || badge) && (
      <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-cyan-400/20">
        {title && (
          <span className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-cyan-300 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-300 shadow-[0_0_8px_#38e8ff]" />
            {title}
          </span>
        )}
        {badge && (
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/35 text-cyan-200">
            {badge}
          </span>
        )}
      </div>
    )}
    {children}
  </div>
);

interface HoloRadarGaugeProps {
  value: number;
  max?: number;
  unit?: string;
  label: string;
  sublabel?: string;
  colorHex?: string;
  size?: number;
}

/**
 * Rotating concentric sci-fi radar dial gauge with live radial progress arc.
 */
export const HoloRadarGauge: React.FC<HoloRadarGaugeProps> = ({
  value,
  max = 100,
  unit = '%',
  label,
  sublabel,
  colorHex = '#38f6ff',
  size = 96,
}) => {
  const pct = Math.max(0, Math.min(1, value / Math.max(1, max)));
  const r = 34;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - pct);

  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" className="w-full h-full">
          {/* Outer rotating crosshair ring */}
          <g className="animate-holo-spin">
            <circle
              cx="50"
              cy="50"
              r="46"
              fill="none"
              stroke="rgba(56, 224, 255, 0.28)"
              strokeWidth="1"
              strokeDasharray="6 4 2 4"
            />
            <line x1="50" y1="1" x2="50" y2="7" stroke="#38f6ff" strokeWidth="1.5" />
            <line x1="50" y1="93" x2="50" y2="99" stroke="#38f6ff" strokeWidth="1.5" />
            <line x1="1" y1="50" x2="7" y2="50" stroke="#38f6ff" strokeWidth="1.5" />
            <line x1="93" y1="50" x2="99" y2="50" stroke="#38f6ff" strokeWidth="1.5" />
          </g>
          {/* Inner counter-rotating reticle */}
          <g className="animate-holo-spin-rev">
            <circle
              cx="50"
              cy="50"
              r="26"
              fill="none"
              stroke="rgba(56, 224, 255, 0.22)"
              strokeWidth="0.9"
              strokeDasharray="2 5"
            />
          </g>
          {/* Track */}
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="rgba(3, 18, 42, 0.65)"
            stroke="rgba(56, 224, 255, 0.14)"
            strokeWidth="5"
          />
          {/* Live glowing arc */}
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke={colorHex}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 50 50)"
            style={{ filter: `drop-shadow(0 0 6px ${colorHex})` }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span
            className="font-mono font-black text-base leading-none text-white"
            style={{ textShadow: `0 0 10px ${colorHex}` }}
          >
            {Math.round(value)}
            <span className="text-[10px] font-bold text-cyan-200">{unit}</span>
          </span>
          {sublabel && (
            <span className="text-[8px] font-mono uppercase tracking-wider text-cyan-300/80 mt-0.5">
              {sublabel}
            </span>
          )}
        </div>
      </div>
      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-300 mt-1">
        {label}
      </span>
    </div>
  );
};

interface HoloSpinalCoreScannerProps {
  accentHex: string;
  headline: string;
  metricLabel: string;
  metricValue: string;
  bullets: string[];
}

/**
 * Circular anatomical spinal/kinetic cross-section scanner directly inspired by
 * the glowing circular neural/spinal core widget in the reference HUD.
 */
export const HoloSpinalCoreScanner: React.FC<HoloSpinalCoreScannerProps> = ({
  accentHex,
  headline,
  metricLabel,
  metricValue,
  bullets,
}) => (
  <HoloCornerFrame title={headline} badge={metricValue}>
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 120 120" className="w-24 h-24 shrink-0">
        <defs>
          <radialGradient id="coreScanGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={accentHex} stopOpacity="0.45" />
            <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#020817" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="60" cy="60" r="54" fill="url(#coreScanGlow)" />
        <g className="animate-holo-spin">
          <circle
            cx="60"
            cy="60"
            r="49"
            fill="none"
            stroke="rgba(103, 243, 255, 0.55)"
            strokeWidth="1.2"
            strokeDasharray="18 6 4 6"
          />
        </g>
        <circle cx="60" cy="60" r="39" fill="none" stroke={accentHex} strokeOpacity="0.65" strokeWidth="1.4" />
        {/* Stylized spinal column & branching neural/kinetic filaments */}
        <line
          x1="60"
          y1="24"
          x2="60"
          y2="96"
          stroke={accentHex}
          strokeWidth="2.4"
          style={{ filter: `drop-shadow(0 0 5px ${accentHex})` }}
        />
        {[30, 39, 48, 57, 66, 75, 84, 91].map((y, idx) => {
          const spread = 14 + Math.sin(idx * 0.7) * 9;
          return (
            <g key={y}>
              <circle cx="60" cy={y} r="2.2" fill="#e0f9ff" />
              <path
                d={`M60 ${y} Q${60 - spread * 0.55} ${y - 2} ${60 - spread} ${y + 3}`}
                fill="none"
                stroke={accentHex}
                strokeOpacity="0.72"
                strokeWidth="1.1"
              />
              <path
                d={`M60 ${y} Q${60 + spread * 0.55} ${y - 2} ${60 + spread} ${y + 3}`}
                fill="none"
                stroke={accentHex}
                strokeOpacity="0.72"
                strokeWidth="1.1"
              />
            </g>
          );
        })}
      </svg>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
          {metricLabel}
        </div>
        <ul className="space-y-1">
          {bullets.slice(0, 3).map((b, i) => (
            <li key={i} className="text-[11px] text-cyan-100/90 leading-snug flex items-start gap-1.5">
              <span className="text-cyan-400 font-bold shrink-0">▸</span>
              <span className="line-clamp-2">{b}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  </HoloCornerFrame>
);

interface HoloTelemetryBarProps {
  leftLabel: string;
  rightLabel: string;
  progressPct: number;
  secondaryPct?: number;
}

/**
 * Glowing horizontal holographic telemetry bar with luminous cyan orb markers
 * (matching the bottom telemetry strip in the reference image).
 */
export const HoloTelemetryBar: React.FC<HoloTelemetryBarProps> = ({
  leftLabel,
  rightLabel,
  progressPct,
  secondaryPct,
}) => {
  const p1 = Math.max(2, Math.min(98, progressPct));
  const p2 = secondaryPct !== undefined ? Math.max(2, Math.min(98, secondaryPct)) : undefined;

  return (
    <div className="holo-panel-glass rounded-xl px-4 py-2.5 space-y-1.5">
      <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-cyan-300">
        <span>{leftLabel}</span>
        <span className="text-cyan-100">{rightLabel}</span>
      </div>
      <div className="relative h-2 rounded-full bg-cyan-950/80 border border-cyan-400/25 overflow-visible">
        <div
          className="h-full rounded-full bg-gradient-to-r from-blue-600 via-cyan-400 to-cyan-200 transition-all duration-150"
          style={{ width: `${p1}%`, boxShadow: '0 0 12px rgba(56, 246, 255, 0.8)' }}
        />
        <span
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-cyan-300 shadow-[0_0_12px_#38f6ff] transition-all duration-150"
          style={{ left: `${p1}%` }}
        />
      </div>
      {p2 !== undefined && (
        <div className="relative h-1.5 rounded-full bg-slate-900/90 border border-cyan-500/20 overflow-visible">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-300 transition-all duration-150"
            style={{ width: `${p2}%` }}
          />
          <span
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-emerald-300 shadow-[0_0_8px_#34d399] transition-all duration-150"
            style={{ left: `${p2}%` }}
          />
        </div>
      )}
    </div>
  );
};
