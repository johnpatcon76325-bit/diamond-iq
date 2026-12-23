import React, { useMemo, useState } from 'react';
import { Activity, Calculator, Dumbbell, Edit3, Save, ShieldAlert, Sparkles } from 'lucide-react';
import type {
  BodyCompPlan,
  MaxLiftInputs,
  MuscleGroupId,
  PowerTier,
  StudentProfile,
} from '../../types/domain';
import {
  estimateOneRepMax,
  evaluateBodyComposition,
} from '../../bodycomp/strengthBenchmarks';
import { POWER_TIER_COLORS } from '../hologram/hologramUtils';

interface BodyCompositionTabProps {
  student: StudentProfile;
  plan: BodyCompPlan;
  isCoach: boolean;
  onSavePlan: (plan: BodyCompPlan) => Promise<void>;
}

const LIFT_FIELDS: { key: keyof MaxLiftInputs; label: string; muscle: string; unit: string }[] = [
  { key: 'backSquatLbs', label: 'Back Squat (1RM)', muscle: 'Quads & Front Block', unit: 'lbs' },
  { key: 'trapBarDeadliftLbs', label: 'Trap Bar Deadlift (1RM)', muscle: 'Glutes & Posterior Chain', unit: 'lbs' },
  { key: 'benchPressLbs', label: 'Bench Press (1RM)', muscle: 'Chest & Pressing', unit: 'lbs' },
  { key: 'bentOverRowLbs', label: 'Bent-Over Row (1RM)', muscle: 'Upper Back & Lats', unit: 'lbs' },
  { key: 'overheadPressLbs', label: 'Overhead / Landmine Press', muscle: 'Shoulders & Arm Armor', unit: 'lbs' },
  { key: 'rotationalPowerLbs', label: 'Cable Chop / Rotational Force', muscle: 'Core & Obliques', unit: 'lbs' },
  { key: 'gripLbs', label: 'Grip Strength / Carry', muscle: 'Forearms & Grip', unit: 'lbs' },
  { key: 'calfRaiseLbs', label: 'Standing Calf Load', muscle: 'Calves & Ankle Stiffness', unit: 'lbs' },
];

export const BodyCompositionTab: React.FC<BodyCompositionTabProps> = ({
  student,
  plan,
  isCoach,
  onSavePlan,
}) => {
  const [bodyView, setBodyView] = useState<'front' | 'back'>('front');
  const [selectedMuscleId, setSelectedMuscleId] = useState<MuscleGroupId>('shoulders');
  const [editing, setEditing] = useState(false);

  // Coach edit draft
  const [height, setHeight] = useState(plan.height || student.height);
  const [weightLbs, setWeightLbs] = useState(String(plan.weightLbs || student.weightLbs));
  const [bodyFatPct, setBodyFatPct] = useState(plan.bodyFatPct ? String(plan.bodyFatPct) : '');
  const [lifts, setLifts] = useState<MaxLiftInputs>({ ...plan.maxLifts });
  const [savedNotice, setSavedNotice] = useState(false);

  // Rep-max helper calculator
  const [calcWeight, setCalcWeight] = useState('185');
  const [calcReps, setCalcReps] = useState('5');
  const [calcTarget, setCalcTarget] = useState<keyof MaxLiftInputs>('backSquatLbs');

  const liveDraftPlan: BodyCompPlan = useMemo(
    () => ({
      ...plan,
      height,
      weightLbs: Number(weightLbs) || plan.weightLbs,
      bodyFatPct: bodyFatPct ? Number(bodyFatPct) : undefined,
      maxLifts: lifts,
    }),
    [plan, height, weightLbs, bodyFatPct, lifts]
  );

  const report = useMemo(
    () => evaluateBodyComposition(editing ? liveDraftPlan : plan, student.age),
    [editing, liveDraftPlan, plan, student.age]
  );

  const byId = useMemo(
    () => Object.fromEntries(report.muscles.map((m) => [m.id, m])),
    [report.muscles]
  );
  const selectedMuscle = byId[selectedMuscleId] ?? report.muscles[0];

  const tierFill = (id: MuscleGroupId) => {
    const tier: PowerTier = byId[id]?.tier ?? 'yellow';
    return POWER_TIER_COLORS[tier].hex;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSavePlan({
      ...liveDraftPlan,
      updatedAt: new Date().toISOString(),
    });
    setEditing(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const applyCalcToLift = () => {
    const est = estimateOneRepMax(Number(calcWeight) || 0, Number(calcReps) || 1);
    setLifts((prev) => ({ ...prev, [calcTarget]: est }));
  };

  const overallStyle = POWER_TIER_COLORS[report.overallTier];

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-cyan-400" />
            {student.name} — Digital Body Composition & Strength Map
          </h2>
          <p className="text-xs text-slate-400">
            Cross-references max lifts against comparable {plan.height} · {plan.weightLbs} lbs baseball athlete averages to spotlight strength vs. deficiency.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {savedNotice && (
            <span className="text-xs font-semibold text-emerald-300">Saved & synced!</span>
          )}
          {isCoach && (
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/20 border border-cyan-400/45 px-4 py-2 text-xs font-bold text-cyan-100 hover:bg-cyan-500/30 transition"
            >
              <Edit3 className="w-4 h-4" />
              {editing ? 'Close Editor' : 'Edit Height, Weight & Max Lifts'}
            </button>
          )}
        </div>
      </div>

      {/* Coach Manual Height, Weight & Max Lifts Input Drawer */}
      {editing && isCoach && (
        <form onSubmit={handleSave} className="hud-panel rounded-2xl p-5 space-y-4 border-cyan-400/40">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-slate-300 font-semibold block mb-1">
                Height (e.g. 6&apos;1&quot;)
              </label>
              <input
                type="text"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-300 font-semibold block mb-1">
                Weight (lbs)
              </label>
              <input
                type="number"
                value={weightLbs}
                onChange={(e) => setWeightLbs(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-300 font-semibold block mb-1">
                Body Fat % (Optional)
              </label>
              <input
                type="number"
                step="0.5"
                value={bodyFatPct}
                onChange={(e) => setBodyFatPct(e.target.value)}
                placeholder="e.g. 12.5"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          {/* Max Lift Inputs Grid */}
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-cyan-300 mb-2">
              Athlete Max Lifts (1RM in lbs — updates muscle indicators live)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {LIFT_FIELDS.map((f) => (
                <div key={f.key} className="rounded-xl bg-slate-950/80 border border-slate-800 p-2.5">
                  <label className="text-[11px] font-semibold text-slate-200 block">{f.label}</label>
                  <span className="text-[10px] text-slate-500 block mb-1">{f.muscle}</span>
                  <input
                    type="number"
                    min={0}
                    max={1500}
                    value={lifts[f.key]}
                    onChange={(e) =>
                      setLifts((prev) => ({ ...prev, [f.key]: Number(e.target.value) || 0 }))
                    }
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-sm font-mono text-cyan-200"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Quick Rep-Max -> 1RM Helper */}
          <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-amber-300 inline-flex items-center gap-1">
              <Calculator className="w-3.5 h-3.5" /> Rep-Max → 1RM Helper:
            </span>
            <input
              type="number"
              value={calcWeight}
              onChange={(e) => setCalcWeight(e.target.value)}
              className="w-20 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-white"
              aria-label="Calculator weight"
            />
            <span className="text-slate-400">lbs ×</span>
            <input
              type="number"
              value={calcReps}
              onChange={(e) => setCalcReps(e.target.value)}
              className="w-16 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-white"
              aria-label="Calculator reps"
            />
            <span className="text-slate-400">
              reps = <strong className="text-cyan-300">{estimateOneRepMax(Number(calcWeight), Number(calcReps))} lbs 1RM</strong>
            </span>
            <select
              value={calcTarget}
              onChange={(e) => setCalcTarget(e.target.value as keyof MaxLiftInputs)}
              className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-white"
            >
              {LIFT_FIELDS.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={applyCalcToLift}
              className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 px-2.5 py-1 font-bold text-cyan-200"
            >
              Apply
            </button>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold px-5 py-2.5 text-sm"
            >
              <Save className="w-4 h-4" />
              Save Body Comp & Max Lifts
            </button>
          </div>
        </form>
      )}

      {/* Main 3-Column Sci-Fi Anatomical HUD */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left HUD: Anthropometrics & Comparable Athlete Context */}
        <div className="xl:col-span-3 space-y-4">
          <div className="hud-panel rounded-2xl p-4 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-widest text-cyan-300">
              Athlete Frame Profile
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400 uppercase">Height</div>
                <div className="text-xl font-black text-white font-mono">
                  {editing ? height : plan.height}
                </div>
              </div>
              <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400 uppercase">Weight</div>
                <div className="text-xl font-black text-cyan-300 font-mono">
                  {report.weightLbs} <span className="text-xs font-normal text-slate-400">lbs</span>
                </div>
              </div>
              <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400 uppercase">BMI / Index</div>
                <div className="text-lg font-extrabold text-white font-mono">{report.bmi}</div>
              </div>
              <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400 uppercase">Body Fat</div>
                <div className="text-lg font-extrabold text-white font-mono">
                  {plan.bodyFatPct ? `${plan.bodyFatPct}%` : '—'}
                </div>
              </div>
            </div>
            <div className="rounded-xl bg-cyan-500/10 border border-cyan-400/30 px-3 py-2 text-xs text-cyan-100 font-semibold">
              {report.frameLabel} · Age {student.age} Cohort
            </div>
          </div>

          <div className={`hud-panel rounded-2xl p-4 border ${overallStyle.bgClass}`}>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase font-bold text-slate-200">Overall Strength Index</div>
                <div className={`text-xs font-bold ${overallStyle.textClass}`}>
                  vs. Comparable Baseball Avg
                </div>
              </div>
              <div className="text-3xl font-black text-white font-mono">
                {report.overallStrengthScore}%
              </div>
            </div>
          </div>

          {/* Priority Weaknesses */}
          <div className="hud-panel rounded-2xl p-4 space-y-2.5">
            <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              Priority Strength Targets
            </div>
            {report.priorityWeaknesses.length === 0 ? (
              <p className="text-xs text-emerald-300">
                All major muscle groups meet or exceed comparable athlete averages!
              </p>
            ) : (
              <div className="space-y-2">
                {report.priorityWeaknesses.map((m) => {
                  const st = POWER_TIER_COLORS[m.tier];
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMuscleId(m.id)}
                      className="w-full text-left rounded-xl bg-slate-950/85 border border-slate-800 hover:border-cyan-400/40 p-2.5 transition"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-white flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: st.hex }} />
                          {m.label}
                        </span>
                        <span className={`font-mono font-bold ${st.textClass}`}>{m.ratioPct}%</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        -{m.gapLbs} lbs behind comparable avg ({m.comparableAvgLbs} lbs)
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Center Stage: Realistic Glowing Blue Digital Human Anatomical Figure */}
        <div className="xl:col-span-5 hud-panel rounded-2xl p-4 flex flex-col items-center justify-between relative overflow-hidden min-h-[540px]">
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at 50% 48%, rgba(0, 229, 255, 0.2) 0%, rgba(7, 25, 62, 0.45) 42%, rgba(4, 8, 18, 0.96) 80%)',
            }}
          />

          {/* Top Toggle: Front Anatomy / Back Anatomy + Legend */}
          <div className="relative z-10 w-full flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-slate-950/90 border border-cyan-400/35 p-1">
              <button
                type="button"
                onClick={() => setBodyView('front')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  bodyView === 'front' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                Front Anatomy
              </button>
              <button
                type="button"
                onClick={() => setBodyView('back')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  bodyView === 'back' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                Back Anatomy
              </button>
            </div>

            <div className="flex items-center gap-2 text-[10px] font-bold">
              <span className="text-emerald-300">● Strong</span>
              <span className="text-amber-300">● Solid</span>
              <span className="text-orange-300">● Needs Work</span>
              <span className="text-red-400">● Priority</span>
            </div>
          </div>

          {/* High-Detail Interactive Glowing Digital Human Figure SVG */}
          <svg viewBox="0 0 360 560" className="relative z-10 w-full max-w-[330px] h-[465px] select-none">
            <defs>
              <linearGradient id="holoBodyGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#38E8FF" stopOpacity="0.28" />
                <stop offset="50%" stopColor="#0E4A9E" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#38E8FF" stopOpacity="0.24" />
              </linearGradient>
              <filter id="muscleGlow" x="-35%" y="-35%" width="170%" height="170%">
                <feGaussianBlur stdDeviation="5.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Subtle Cybernetic Calibration Grid & Height Ruler */}
            <line x1="28" y1="36" x2="28" y2="532" stroke="rgba(56,189,248,0.28)" strokeDasharray="3 4" />
            <text x="16" y="290" fill="#38BDF8" fontSize="10" fontFamily="monospace" transform="rotate(-90 16 290)" textAnchor="middle">
              HEIGHT {editing ? height : plan.height} · {report.weightLbs} LBS
            </text>
            <ellipse cx="180" cy="534" rx="88" ry="12" fill="none" stroke="rgba(0,229,255,0.45)" strokeWidth="1.5" />
            <ellipse cx="180" cy="534" rx="58" ry="7" fill="rgba(0,229,255,0.12)" stroke="rgba(0,229,255,0.3)" />

            {/* Sculpted Realistic Human Silhouette Shell (Glowing Cyan X-Ray Rim) */}
            <g stroke="#58F2FF" strokeWidth="1.8" fill="url(#holoBodyGrad)">
              {/* Head & Jaw */}
              <path d="M180 28 C162 28 153 42 154 60 C155 77 166 93 180 95 C194 93 205 77 206 60 C207 42 198 28 180 28 Z" />
              {/* Neck & Traps */}
              <path d="M167 92 L164 112 L134 126 L124 140 L236 140 L226 126 L196 112 L193 92 Z" />
              {/* Torso & Pelvis */}
              <path d="M124 140 C122 175 130 212 140 248 C134 272 132 294 136 314 L177 322 L183 322 L224 314 C228 294 226 272 220 248 C230 212 238 175 236 140 Z" />
              {/* Left Arm & Hand */}
              <path d="M124 140 C108 152 100 185 96 222 C90 258 84 290 79 318 C75 332 82 344 90 342 C98 340 100 326 102 315 C110 288 117 254 122 220 C125 195 128 168 134 148 Z" />
              {/* Right Arm & Hand */}
              <path d="M236 140 C252 152 260 185 264 222 C270 258 276 290 281 318 C285 332 278 344 270 342 C262 340 260 326 258 315 C250 288 243 254 238 220 C235 195 232 168 226 148 Z" />
              {/* Left Leg & Foot */}
              <path d="M136 314 C132 358 136 402 142 434 C140 468 142 500 144 522 L130 532 L162 532 L164 518 C168 492 170 460 168 430 C172 396 176 356 177 322 Z" />
              {/* Right Leg & Foot */}
              <path d="M224 314 C228 358 224 402 218 434 C220 468 218 500 216 522 L230 532 L198 532 L196 518 C192 492 190 460 192 430 C188 396 184 356 183 322 Z" />
            </g>

            {/* Luminous Internal Spinal Axis */}
            <line x1="180" y1="100" x2="180" y2="306" stroke="rgba(125,211,252,0.55)" strokeWidth="2.5" strokeDasharray="5 5" />

            {/* Interactive Color-Coded Muscle Groups (Green / Yellow / Orange / Red) */}
            {bodyView === 'front' ? (
              <g filter="url(#muscleGlow)">
                {/* Shoulders (Deltoids L & R) */}
                <g onClick={() => setSelectedMuscleId('shoulders')} className="cursor-pointer">
                  <ellipse cx="122" cy="148" rx="18" ry="22" fill={tierFill('shoulders')} fillOpacity={selectedMuscleId === 'shoulders' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'shoulders' ? 2 : 0.6} />
                  <ellipse cx="238" cy="148" rx="18" ry="22" fill={tierFill('shoulders')} fillOpacity={selectedMuscleId === 'shoulders' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'shoulders' ? 2 : 0.6} />
                </g>

                {/* Chest (Pectorals L & R) */}
                <g onClick={() => setSelectedMuscleId('chest')} className="cursor-pointer">
                  <path d="M138 148 Q160 140 177 152 L177 192 Q154 198 136 184 Z" fill={tierFill('chest')} fillOpacity={selectedMuscleId === 'chest' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'chest' ? 2 : 0.6} />
                  <path d="M222 148 Q200 140 183 152 L183 192 Q206 198 224 184 Z" fill={tierFill('chest')} fillOpacity={selectedMuscleId === 'chest' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'chest' ? 2 : 0.6} />
                </g>

                {/* Core & Obliques */}
                <g onClick={() => setSelectedMuscleId('coreObliques')} className="cursor-pointer">
                  <rect x="150" y="198" width="60" height="84" rx="18" fill={tierFill('coreObliques')} fillOpacity={selectedMuscleId === 'coreObliques' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'coreObliques' ? 2 : 0.6} />
                </g>

                {/* Forearms & Grip (L & R) */}
                <g onClick={() => setSelectedMuscleId('forearmsGrip')} className="cursor-pointer">
                  <path d="M98 232 L114 236 L102 314 L84 310 Z" fill={tierFill('forearmsGrip')} fillOpacity={selectedMuscleId === 'forearmsGrip' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'forearmsGrip' ? 2 : 0.6} />
                  <path d="M262 232 L246 236 L258 314 L276 310 Z" fill={tierFill('forearmsGrip')} fillOpacity={selectedMuscleId === 'forearmsGrip' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'forearmsGrip' ? 2 : 0.6} />
                </g>

                {/* Quads (L & R) */}
                <g onClick={() => setSelectedMuscleId('quads')} className="cursor-pointer">
                  <path d="M139 318 C136 356 140 398 147 424 L166 424 C171 392 174 354 174 322 Z" fill={tierFill('quads')} fillOpacity={selectedMuscleId === 'quads' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'quads' ? 2 : 0.6} />
                  <path d="M221 318 C224 356 220 398 213 424 L194 424 C189 392 186 354 186 322 Z" fill={tierFill('quads')} fillOpacity={selectedMuscleId === 'quads' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'quads' ? 2 : 0.6} />
                </g>

                {/* Calves (L & R) */}
                <g onClick={() => setSelectedMuscleId('calves')} className="cursor-pointer">
                  <ellipse cx="154" cy="472" rx="12" ry="34" fill={tierFill('calves')} fillOpacity={selectedMuscleId === 'calves' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'calves' ? 2 : 0.6} />
                  <ellipse cx="206" cy="472" rx="12" ry="34" fill={tierFill('calves')} fillOpacity={selectedMuscleId === 'calves' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'calves' ? 2 : 0.6} />
                </g>
              </g>
            ) : (
              <g filter="url(#muscleGlow)">
                {/* Rear Deltoids / Shoulders */}
                <g onClick={() => setSelectedMuscleId('shoulders')} className="cursor-pointer">
                  <ellipse cx="122" cy="148" rx="18" ry="22" fill={tierFill('shoulders')} fillOpacity={selectedMuscleId === 'shoulders' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'shoulders' ? 2 : 0.6} />
                  <ellipse cx="238" cy="148" rx="18" ry="22" fill={tierFill('shoulders')} fillOpacity={selectedMuscleId === 'shoulders' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'shoulders' ? 2 : 0.6} />
                </g>

                {/* Upper Back & Lats */}
                <g onClick={() => setSelectedMuscleId('upperBack')} className="cursor-pointer">
                  <path d="M134 140 L226 140 L214 238 L180 250 L146 238 Z" fill={tierFill('upperBack')} fillOpacity={selectedMuscleId === 'upperBack' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'upperBack' ? 2 : 0.6} />
                </g>

                {/* Glutes & Hamstrings (Posterior Chain) */}
                <g onClick={() => setSelectedMuscleId('glutesHamstrings')} className="cursor-pointer">
                  <ellipse cx="158" cy="300" rx="22" ry="24" fill={tierFill('glutesHamstrings')} fillOpacity={selectedMuscleId === 'glutesHamstrings' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'glutesHamstrings' ? 2 : 0.6} />
                  <ellipse cx="202" cy="300" rx="22" ry="24" fill={tierFill('glutesHamstrings')} fillOpacity={selectedMuscleId === 'glutesHamstrings' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'glutesHamstrings' ? 2 : 0.6} />
                  <path d="M140 326 L173 326 L166 420 L145 420 Z" fill={tierFill('glutesHamstrings')} fillOpacity={selectedMuscleId === 'glutesHamstrings' ? 0.88 : 0.62} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'glutesHamstrings' ? 2 : 0.6} />
                  <path d="M220 326 L187 326 L194 420 L215 420 Z" fill={tierFill('glutesHamstrings')} fillOpacity={selectedMuscleId === 'glutesHamstrings' ? 0.88 : 0.62} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'glutesHamstrings' ? 2 : 0.6} />
                </g>

                {/* Forearms */}
                <g onClick={() => setSelectedMuscleId('forearmsGrip')} className="cursor-pointer">
                  <path d="M98 232 L114 236 L102 314 L84 310 Z" fill={tierFill('forearmsGrip')} fillOpacity={selectedMuscleId === 'forearmsGrip' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'forearmsGrip' ? 2 : 0.6} />
                  <path d="M262 232 L246 236 L258 314 L276 310 Z" fill={tierFill('forearmsGrip')} fillOpacity={selectedMuscleId === 'forearmsGrip' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'forearmsGrip' ? 2 : 0.6} />
                </g>

                {/* Calves */}
                <g onClick={() => setSelectedMuscleId('calves')} className="cursor-pointer">
                  <ellipse cx="154" cy="472" rx="13" ry="36" fill={tierFill('calves')} fillOpacity={selectedMuscleId === 'calves' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'calves' ? 2 : 0.6} />
                  <ellipse cx="206" cy="472" rx="13" ry="36" fill={tierFill('calves')} fillOpacity={selectedMuscleId === 'calves' ? 0.92 : 0.68} stroke="#FFFFFF" strokeWidth={selectedMuscleId === 'calves' ? 2 : 0.6} />
                </g>
              </g>
            )}
          </svg>

          <div className="relative z-10 text-[11px] text-slate-400">
            Tap any glowing muscle group on the figure to inspect exact lift benchmarks & exercises
          </div>
        </div>

        {/* Right HUD: Selected Muscle Drilldown + Full 8-Muscle Benchmark Matrix */}
        <div className="xl:col-span-4 space-y-4">
          {selectedMuscle && (
            <div className="hud-panel rounded-2xl p-4 space-y-3 border-cyan-400/35">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                    Selected Muscle Group
                  </div>
                  <h3 className="text-base font-bold text-white">{selectedMuscle.label}</h3>
                  <p className="text-[11px] text-slate-400">{selectedMuscle.liftLabel}</p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-xl text-xs font-black font-mono border ${POWER_TIER_COLORS[selectedMuscle.tier].bgClass} ${POWER_TIER_COLORS[selectedMuscle.tier].textClass}`}
                >
                  {selectedMuscle.ratioPct}%
                </span>
              </div>

              {/* Current vs Comparable Average Bar */}
              <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Athlete Max Lift:</span>
                  <span className="font-mono font-bold text-white">{selectedMuscle.currentLbs} lbs</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Comparable Avg ({plan.height} / {plan.weightLbs} lbs):</span>
                  <span className="font-mono font-bold text-cyan-300">{selectedMuscle.comparableAvgLbs} lbs</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, selectedMuscle.ratioPct)}%`,
                      backgroundColor: POWER_TIER_COLORS[selectedMuscle.tier].hex,
                    }}
                  />
                </div>
                <div className="text-[11px] text-slate-300">
                  {selectedMuscle.gapLbs > 0
                    ? `Needs +${selectedMuscle.gapLbs} lbs to reach comparable athlete benchmark.`
                    : `Exceeds comparable athlete average by +${selectedMuscle.currentLbs - selectedMuscle.comparableAvgLbs} lbs!`}
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                <strong className="text-cyan-200">Baseball Impact:</strong> {selectedMuscle.baseballImpact}
              </p>

              <div className="space-y-1">
                <div className="text-[11px] font-bold text-emerald-300 flex items-center gap-1">
                  <Dumbbell className="w-3.5 h-3.5" /> Recommended Baseball Lifts
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedMuscle.recommendedExercises.map((ex) => (
                    <span
                      key={ex}
                      className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-[11px] text-slate-200"
                    >
                      {ex}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* All 8 Muscle Groups Quick Matrix */}
          <div className="hud-panel rounded-2xl p-4 space-y-2">
            <div className="text-xs font-bold text-white flex items-center gap-1.5 mb-1">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              All Muscle Group Ratings
            </div>
            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
              {report.muscles.map((m) => {
                const st = POWER_TIER_COLORS[m.tier];
                const active = selectedMuscleId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setSelectedMuscleId(m.id);
                      if (m.id === 'upperBack' || m.id === 'glutesHamstrings') setBodyView('back');
                      else if (m.id === 'chest' || m.id === 'coreObliques' || m.id === 'quads') setBodyView('front');
                    }}
                    className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs border transition ${
                      active
                        ? 'bg-cyan-500/15 border-cyan-400/60'
                        : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <span className="font-semibold text-white flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: st.hex }} />
                      {m.label}
                    </span>
                    <span className={`font-mono font-bold ${st.textClass}`}>
                      {m.currentLbs}/{m.comparableAvgLbs} lbs
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
