import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, Flame, Plus, Target, TrendingUp } from 'lucide-react';
import type { MetricReading, MilestoneThreshold, ProgressPlan, StudentProfile } from '../../types/domain';
import { formatLocalDateKey } from '../../data/quoteBank';
import {
  computeBaselineDelta,
  getLatestMetricValue,
  getPieCompletionPct,
  type TrackableMetricKey,
} from '../../progress/milestoneEngine';

interface ProgressTabProps {
  student: StudentProfile;
  progress: ProgressPlan;
  isCoach: boolean;
  onLogMetric: (
    reading: Omit<MetricReading, 'id'>,
    baselinePatch?: Partial<ProgressPlan['baseline']>
  ) => Promise<void>;
  onAddThreshold?: (threshold: Omit<MilestoneThreshold, 'id' | 'completed'>) => Promise<void>;
}

const METRIC_META: Record<
  TrackableMetricKey,
  { label: string; unit: string; color: string; lowerIsBetter?: boolean }
> = {
  maxMph: { label: 'Max Throw MPH', unit: 'MPH', color: '#00E5FF' },
  exitVelo: { label: 'Exit Velo', unit: 'MPH', color: '#22C55E' },
  popTimeSec: { label: 'Pop-Time', unit: 'sec', color: '#F59E0B', lowerIsBetter: true },
  powerTransferScore: { label: 'Power Transfer', unit: '%', color: '#A855F7' },
  quicknessScore: { label: 'Quickness Index', unit: 'pts', color: '#38BDF8' },
};

const SLICE_PALETTE = ['#22C55E', '#00E5FF', '#38BDF8', '#A855F7', '#F59E0B', '#EC4899'];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeSlice(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export const ProgressTab: React.FC<ProgressTabProps> = ({
  student,
  progress,
  isCoach,
  onLogMetric,
}) => {
  const defaultMetric: TrackableMetricKey =
    progress.baseline.popTimeSec !== undefined
      ? 'popTimeSec'
      : progress.baseline.exitVelo !== undefined
        ? 'exitVelo'
        : 'maxMph';

  const [activeMetric, setActiveMetric] = useState<TrackableMetricKey>(defaultMetric);
  const [selectedSliceId, setSelectedSliceId] = useState<string | null>(null);
  const [showLogForm, setShowLogForm] = useState(false);

  const [logMph, setLogMph] = useState('');
  const [logExit, setLogExit] = useState('');
  const [logPop, setLogPop] = useState('');
  const [logNote, setLogNote] = useState('');
  const [setAsBaseline, setSetAsBaseline] = useState(false);

  const piePct = useMemo(() => getPieCompletionPct(progress.currentGoal), [progress.currentGoal]);
  const completedSlices = progress.currentGoal.thresholds.filter((t) => t.completed).length;

  const seriesPoints = useMemo(() => {
    return progress.metricHistory
      .map((entry) => ({ date: entry.date, value: entry[activeMetric], note: entry.note }))
      .filter((p): p is { date: string; value: number; note: string | undefined } => typeof p.value === 'number');
  }, [progress.metricHistory, activeMetric]);

  const metricMeta = METRIC_META[activeMetric];
  const baselineVal = progress.baseline[activeMetric];

  const handleSubmitReading = async (e: React.FormEvent) => {
    e.preventDefault();
    const maxMph = logMph ? Number(logMph) : undefined;
    const exitVelo = logExit ? Number(logExit) : undefined;
    const popTimeSec = logPop ? Number(logPop) : undefined;
    if (maxMph === undefined && exitVelo === undefined && popTimeSec === undefined) return;

    const baselinePatch = setAsBaseline
      ? {
          ...(maxMph !== undefined ? { maxMph } : {}),
          ...(exitVelo !== undefined ? { exitVelo } : {}),
          ...(popTimeSec !== undefined ? { popTimeSec } : {}),
          recordedAt: formatLocalDateKey(),
        }
      : undefined;

    await onLogMetric(
      {
        date: formatLocalDateKey(),
        maxMph,
        exitVelo,
        popTimeSec,
        source: setAsBaseline ? 'baseline' : 'coach_log',
        note: logNote.trim() || undefined,
      },
      baselinePatch
    );

    setLogMph('');
    setLogExit('');
    setLogPop('');
    setLogNote('');
    setSetAsBaseline(false);
    setShowLogForm(false);
  };

  const kpiMetrics: TrackableMetricKey[] = ['maxMph', 'exitVelo', 'popTimeSec', 'powerTransferScore'];

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-cyan-400" />
            {student.name} — Performance Progress & Milestones
          </h2>
          <p className="text-xs text-slate-400">
            Baseline captured {progress.baseline.recordedAt} · Pie chart fills automatically as workouts, nutrition, and Deep Analysis milestones hit.
          </p>
        </div>
        {isCoach && (
          <button
            type="button"
            onClick={() => setShowLogForm((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-500/20 border border-cyan-400/40 px-4 py-2 text-sm font-semibold text-cyan-200 hover:bg-cyan-500/30 transition"
          >
            <Plus className="w-4 h-4" />
            Log Metric / Baseline
          </button>
        )}
      </div>

      {/* Coach Metric Logger */}
      {showLogForm && isCoach && (
        <form onSubmit={handleSubmitReading} className="hud-panel rounded-2xl p-4 grid grid-cols-1 md:grid-cols-5 gap-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1">Max Throw (MPH)</label>
            <input
              type="number"
              step="0.1"
              value={logMph}
              onChange={(e) => setLogMph(e.target.value)}
              placeholder="e.g. 84.5"
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Exit Velo (MPH)</label>
            <input
              type="number"
              step="0.1"
              value={logExit}
              onChange={(e) => setLogExit(e.target.value)}
              placeholder="e.g. 90.2"
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Pop-Time (sec)</label>
            <input
              type="number"
              step="0.01"
              value={logPop}
              onChange={(e) => setLogPop(e.target.value)}
              placeholder="e.g. 1.98"
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Coach Note</label>
            <input
              type="text"
              value={logNote}
              onChange={(e) => setLogNote(e.target.value)}
              placeholder="Live BP / Bullpen radar"
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="flex flex-col justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={setAsBaseline}
                onChange={(e) => setSetAsBaseline(e.target.checked)}
                className="accent-cyan-400"
              />
              Set as New Baseline
            </label>
            <button
              type="submit"
              className="rounded-lg bg-cyan-500 text-slate-950 font-bold text-sm py-2 px-3 hover:bg-cyan-400 transition"
            >
              Save Reading
            </button>
          </div>
        </form>
      )}

      {/* Baseline vs Current Stat Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpiMetrics.map((key) => {
          const meta = METRIC_META[key];
          const base = progress.baseline[key];
          const curr = getLatestMetricValue(progress.metricHistory, key, base);
          const delta = computeBaselineDelta(key, base, curr);
          const active = activeMetric === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveMetric(key)}
              className={`hud-panel rounded-2xl p-4 text-left transition ${
                active ? 'ring-2 ring-cyan-400/70' : 'hover:border-cyan-400/40'
              }`}
            >
              <div className="text-xs uppercase tracking-wider text-slate-400">{meta.label}</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold text-white">
                  {curr !== undefined ? `${curr}${meta.unit === '%' ? '%' : ''}` : '—'}
                </span>
                {curr !== undefined && meta.unit !== '%' && (
                  <span className="text-xs text-slate-400">{meta.unit}</span>
                )}
              </div>
              <div className="mt-2 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  Base: {base !== undefined ? `${base}${meta.unit === '%' ? '%' : ` ${meta.unit}`}` : 'Not set'}
                </span>
                {delta && (
                  <span
                    className={`font-semibold px-2 py-0.5 rounded-full ${
                      delta.improved
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {delta.formatted}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Two-Column Grid: Trend Graph + Next-Goal Filling Pie Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Metric Trend Graph */}
        <div className="lg:col-span-7 hud-panel rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-bold text-white">{metricMeta.label} Trend vs. Baseline</h3>
              <p className="text-xs text-slate-400">
                {metricMeta.lowerIsBetter
                  ? 'Lower times are faster — plotted rising upward toward your target.'
                  : 'Higher readings rise upward above your dashed baseline.'}
              </p>
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {kpiMetrics.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setActiveMetric(k)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                    activeMetric === k
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {METRIC_META[k].label}
                </button>
              ))}
            </div>
          </div>

          {seriesPoints.length >= 2 ? (
            <div className="w-full overflow-x-auto">
              <svg viewBox="0 0 560 220" className="w-full h-56">
                {(() => {
                  const vals = seriesPoints.map((p) => p.value);
                  if (baselineVal !== undefined) vals.push(baselineVal);
                  const minV = Math.min(...vals);
                  const maxV = Math.max(...vals);
                  const pad = Math.max(0.2, (maxV - minV) * 0.2);
                  const lo = minV - pad;
                  const hi = maxV + pad;
                  const mapY = (v: number) => {
                    const norm = (v - lo) / Math.max(0.001, hi - lo);
                    const oriented = metricMeta.lowerIsBetter ? 1 - norm : norm;
                    return 190 - oriented * 160;
                  };
                  const mapX = (idx: number) =>
                    45 + (idx / Math.max(1, seriesPoints.length - 1)) * 490;

                  const pts = seriesPoints.map((p, i) => ({
                    ...p,
                    x: mapX(i),
                    y: mapY(p.value),
                  }));
                  const polyline = pts.map((p) => `${p.x},${p.y}`).join(' ');
                  const area = `45,190 ${polyline} ${pts[pts.length - 1].x},190`;
                  const baseY = baselineVal !== undefined ? mapY(baselineVal) : null;

                  return (
                    <>
                      <defs>
                        <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={metricMeta.color} stopOpacity="0.35" />
                          <stop offset="100%" stopColor={metricMeta.color} stopOpacity="0.0" />
                        </linearGradient>
                      </defs>
                      {[40, 90, 140, 190].map((gy) => (
                        <line
                          key={gy}
                          x1="45"
                          y1={gy}
                          x2="535"
                          y2={gy}
                          stroke="rgba(148,163,184,0.14)"
                          strokeDasharray="4 4"
                        />
                      ))}
                      {baseY !== null && (
                        <>
                          <line
                            x1="45"
                            y1={baseY}
                            x2="535"
                            y2={baseY}
                            stroke="#F59E0B"
                            strokeWidth="1.5"
                            strokeDasharray="6 4"
                          />
                          <text x="48" y={baseY - 6} fill="#FCD34D" fontSize="10">
                            Baseline ({baselineVal})
                          </text>
                        </>
                      )}
                      <polygon points={area} fill="url(#trendGrad)" />
                      <polyline
                        fill="none"
                        stroke={metricMeta.color}
                        strokeWidth="3"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        points={polyline}
                      />
                      {pts.map((p, idx) => (
                        <g key={idx}>
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r="5.5"
                            fill="#050914"
                            stroke={metricMeta.color}
                            strokeWidth="2.5"
                          />
                          <text x={p.x} y={p.y - 10} textAnchor="middle" fill="#E2E8F0" fontSize="11" fontWeight="600">
                            {p.value}
                          </text>
                          <text x={p.x} y="210" textAnchor="middle" fill="#94A3B8" fontSize="10">
                            {p.date.slice(5)}
                          </text>
                        </g>
                      ))}
                    </>
                  );
                })()}
              </svg>
            </div>
          ) : (
            <div className="h-52 flex flex-col items-center justify-center text-slate-400 text-sm border border-dashed border-slate-700 rounded-xl">
              <p>Log at least 2 {metricMeta.label} readings to plot your progress trend.</p>
            </div>
          )}
        </div>

        {/* Next-Goal Filling Pie Chart */}
        <div className="lg:col-span-5 hud-panel rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300">
                <Target className="w-3.5 h-3.5" />
                Next Goal · Tier {progress.currentGoal.tierNumber}
              </div>
              <h3 className="text-base font-bold text-white mt-0.5">{progress.currentGoal.title}</h3>
              <p className="text-xs text-slate-400">{progress.currentGoal.targetSummary}</p>
            </div>
            <span
              data-testid="progress-pie-pct"
              className="rounded-xl bg-cyan-500/20 border border-cyan-400/40 px-2.5 py-1 text-sm font-extrabold text-cyan-200"
            >
              {piePct}%
            </span>
          </div>

          {/* Segmented Pie Chart Visual */}
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <svg viewBox="0 0 220 220" className="w-44 h-44 shrink-0">
              <circle cx="110" cy="110" r="94" fill="rgba(15,23,42,0.85)" stroke="rgba(56,189,248,0.22)" strokeWidth="2" />
              {progress.currentGoal.thresholds.map((th, idx) => {
                const count = Math.max(1, progress.currentGoal.thresholds.length);
                const sliceDeg = 360 / count;
                const start = idx * sliceDeg + 2;
                const end = (idx + 1) * sliceDeg - 2;
                const color = SLICE_PALETTE[idx % SLICE_PALETTE.length];
                const fillRatio = th.completed
                  ? 1
                  : th.lowerIsBetter
                    ? Math.max(0.2, Math.min(0.9, 1 - Math.max(0, th.currentValue - th.targetValue) / 0.35))
                    : Math.max(0.15, Math.min(0.95, th.targetValue > 0 ? th.currentValue / th.targetValue : 0));
                const radius = 34 + fillRatio * 56;
                const selected = selectedSliceId === th.id;

                return (
                  <g
                    key={th.id}
                    className="cursor-pointer transition-opacity"
                    onClick={() => setSelectedSliceId(selected ? null : th.id)}
                  >
                    {/* Outer track outline for this slice */}
                    <path
                      d={describeSlice(110, 110, 90, start, end)}
                      fill="rgba(30,41,59,0.5)"
                      stroke="rgba(56,189,248,0.18)"
                      strokeWidth="1"
                    />
                    {/* Filled slice growing from center to outer edge as threshold nears 100% */}
                    <path
                      d={describeSlice(110, 110, radius, start, end)}
                      fill={color}
                      fillOpacity={th.completed ? 0.92 : 0.45}
                      stroke={selected ? '#FFFFFF' : color}
                      strokeWidth={selected ? 2.5 : 1}
                    />
                  </g>
                );
              })}
              {/* Center HUD Ring */}
              <circle cx="110" cy="110" r="36" fill="#050914" stroke="#00E5FF" strokeWidth="2" />
              <text x="110" y="108" textAnchor="middle" fill="#FFFFFF" fontSize="18" fontWeight="800">
                {completedSlices}/{progress.currentGoal.thresholds.length}
              </text>
              <text x="110" y="123" textAnchor="middle" fill="#38BDF8" fontSize="9" fontWeight="600">
                STEPS HIT
              </text>
            </svg>

            {/* Threshold Stepping Stones List */}
            <div className="flex-1 w-full space-y-2">
              {progress.currentGoal.thresholds.map((th, idx) => {
                const color = SLICE_PALETTE[idx % SLICE_PALETTE.length];
                const pct = th.completed
                  ? 100
                  : th.lowerIsBetter
                    ? Math.round(Math.max(10, Math.min(95, (1 - Math.max(0, th.currentValue - th.targetValue) / 0.35) * 100)))
                    : Math.round(Math.min(100, (th.currentValue / Math.max(1, th.targetValue)) * 100));
                return (
                  <div
                    key={th.id}
                    onClick={() => setSelectedSliceId(th.id)}
                    className={`rounded-xl border px-3 py-2 cursor-pointer transition ${
                      th.completed
                        ? 'bg-emerald-500/10 border-emerald-500/40'
                        : 'bg-slate-900/70 border-slate-800 hover:border-cyan-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-white flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: color }} />
                        {th.label}
                      </span>
                      {th.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <span className="text-slate-300 font-mono">
                          {th.currentValue} / {th.targetValue} {th.unit}
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${pct}%`, backgroundColor: color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Completed Tiers Strip */}
          {progress.completedGoals.length > 0 && (
            <div className="pt-2 border-t border-slate-800">
              <div className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5 mb-1.5">
                <Award className="w-4 h-4" />
                Unlocked Goal Tiers ({progress.completedGoals.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {progress.completedGoals.map((g) => (
                  <span
                    key={g.id}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-xs text-emerald-200"
                  >
                    <Flame className="w-3 h-3" /> {g.title}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
