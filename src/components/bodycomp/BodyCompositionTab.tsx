import React, { useMemo, useState } from 'react';
import { Activity, Calculator, Dumbbell, Edit3, Rotate3D, Save, ShieldAlert } from 'lucide-react';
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
import {
  HoloCornerFrame,
  HoloRadarGauge,
  HoloSpinalCoreScanner,
  HoloTelemetryBar,
} from '../hologram/SciFiHudWidgets';
import { BodyCompHologram3D, type BodyCompCameraView } from './BodyCompHologram3D';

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
  const [cameraView, setCameraView] = useState<BodyCompCameraView>('front');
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
  const muscleTiers = useMemo(() => {
    const out = {} as Record<MuscleGroupId, PowerTier>;
    for (const m of report.muscles) out[m.id] = m.tier;
    return out;
  }, [report.muscles]);

  const selectedMuscle = byId[selectedMuscleId] ?? report.muscles[0];
  const overallStyle = POWER_TIER_COLORS[report.overallTier];

  // Sub-index gauges for top sci-fi radar strip
  const lowerAvg = Math.round(
    ((byId.quads?.ratioPct ?? 90) + (byId.glutesHamstrings?.ratioPct ?? 90) + (byId.calves?.ratioPct ?? 90)) / 3
  );
  const upperAvg = Math.round(
    ((byId.shoulders?.ratioPct ?? 90) + (byId.chest?.ratioPct ?? 90) + (byId.upperBack?.ratioPct ?? 90)) / 3
  );
  const coreGripAvg = Math.round(
    ((byId.coreObliques?.ratioPct ?? 90) + (byId.forearmsGrip?.ratioPct ?? 90)) / 2
  );

  const selectMuscleAndFocus = (id: MuscleGroupId) => {
    setSelectedMuscleId(id);
    if (id === 'upperBack' || id === 'glutesHamstrings' || id === 'calves') {
      setCameraView('back');
    } else if (id === 'chest' || id === 'coreObliques' || id === 'quads') {
      setCameraView('front');
    }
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

  return (
    <div className="space-y-4">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-cyan-400" />
            {student.name} — Holographic Body Composition Lab
          </h2>
          <p className="text-xs text-slate-400">
            3D anatomical strength scan cross-referenced against comparable {editing ? height : plan.height} · {report.weightLbs} lbs baseball athletes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {savedNotice && (
            <span className="text-xs font-mono font-bold text-emerald-300">SYNCED TO ATHLETE</span>
          )}
          {isCoach && (
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/20 border border-cyan-400/50 px-4 py-2 text-xs font-bold text-cyan-100 hover:bg-cyan-500/30 transition"
            >
              <Edit3 className="w-4 h-4" />
              {editing ? 'Close Editor' : 'Edit Height, Weight & Max Lifts'}
            </button>
          )}
        </div>
      </div>

      {/* Coach Manual Height, Weight & Max Lifts Editor */}
      {editing && isCoach && (
        <form onSubmit={handleSave} className="holo-panel-glass rounded-2xl p-5 space-y-4 border-cyan-400/45">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-cyan-200 font-mono uppercase block mb-1">
                Height (e.g. 6&apos;1&quot;)
              </label>
              <input
                type="text"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                className="w-full rounded-xl bg-[#020a18] border border-cyan-500/35 px-3 py-2 text-sm text-white font-mono"
              />
            </div>
            <div>
              <label className="text-xs text-cyan-200 font-mono uppercase block mb-1">
                Weight (lbs)
              </label>
              <input
                type="number"
                value={weightLbs}
                onChange={(e) => setWeightLbs(e.target.value)}
                className="w-full rounded-xl bg-[#020a18] border border-cyan-500/35 px-3 py-2 text-sm text-white font-mono"
              />
            </div>
            <div>
              <label className="text-xs text-cyan-200 font-mono uppercase block mb-1">
                Body Fat % (Optional)
              </label>
              <input
                type="number"
                step="0.5"
                value={bodyFatPct}
                onChange={(e) => setBodyFatPct(e.target.value)}
                placeholder="e.g. 12.5"
                className="w-full rounded-xl bg-[#020a18] border border-cyan-500/35 px-3 py-2 text-sm text-white font-mono"
              />
            </div>
          </div>

          <div>
            <div className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-300 mb-2">
              Athlete Max Lifts (1RM in lbs — updates 3D glowing muscles live)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {LIFT_FIELDS.map((f) => (
                <div key={f.key} className="rounded-xl bg-[#020a18] border border-cyan-500/25 p-2.5">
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
                    className="w-full rounded-lg bg-slate-950 border border-cyan-500/30 px-2.5 py-1.5 text-sm font-mono text-cyan-200"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Built-in Rep-Max -> 1RM Calculator */}
          <div className="rounded-xl bg-[#020a18] border border-cyan-500/25 p-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-amber-300 inline-flex items-center gap-1">
              <Calculator className="w-3.5 h-3.5" /> Rep-Max → 1RM Helper:
            </span>
            <input
              type="number"
              value={calcWeight}
              onChange={(e) => setCalcWeight(e.target.value)}
              className="w-20 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-white font-mono"
              aria-label="Calculator weight"
            />
            <span className="text-slate-400">lbs ×</span>
            <input
              type="number"
              value={calcReps}
              onChange={(e) => setCalcReps(e.target.value)}
              className="w-16 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-white font-mono"
              aria-label="Calculator reps"
            />
            <span className="text-slate-400">
              reps ={' '}
              <strong className="text-cyan-300 font-mono">
                {estimateOneRepMax(Number(calcWeight), Number(calcReps))} lbs 1RM
              </strong>
            </span>
            <select
              value={calcTarget}
              onChange={(e) => setCalcTarget(e.target.value as keyof MaxLiftInputs)}
              className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-white"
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
              className="rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 px-2.5 py-1 font-bold text-cyan-200"
            >
              Apply
            </button>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-extrabold px-5 py-2.5 text-sm shadow-[0_0_16px_rgba(56,246,255,0.4)]"
            >
              <Save className="w-4 h-4" />
              Save Body Comp & Max Lifts
            </button>
          </div>
        </form>
      )}

      {/* Cinema-Grade Dark Sci-Fi Holographic Body Comp Lab */}
      <div className="holo-lab-stage holo-grid-bg rounded-2xl p-4 space-y-4">
        {/* Top Radar Gauge Telemetry Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-cyan-400/20">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-400/40">
              <div className="text-[9px] font-mono uppercase tracking-[0.2em] text-cyan-300">
                ANATOMICAL SCAN · AGE {student.age}
              </div>
              <div className="text-xs font-mono font-bold text-white">
                {editing ? height : plan.height} · {report.weightLbs} LBS · BMI {report.bmi}
                {plan.bodyFatPct ? ` · ${plan.bodyFatPct}% BF` : ''}
              </div>
            </div>
            <div className="px-2.5 py-1.5 rounded-lg bg-[#020a18] border border-cyan-500/25 text-[10px] font-mono text-cyan-200">
              {report.frameLabel.toUpperCase()}
            </div>
          </div>

          {/* 4 Live Rotating Radar Gauges */}
          <div className="flex items-center gap-4">
            <HoloRadarGauge
              value={report.overallStrengthScore}
              max={120}
              unit="%"
              label="Overall"
              sublabel="INDEX"
              colorHex={overallStyle.hex}
              size={68}
            />
            <HoloRadarGauge
              value={lowerAvg}
              max={120}
              unit="%"
              label="Lower Half"
              sublabel="DRIVE"
              colorHex="#38f6ff"
              size={68}
            />
            <HoloRadarGauge
              value={upperAvg}
              max={120}
              unit="%"
              label="Upper Body"
              sublabel="ARMOR"
              colorHex="#22c55e"
              size={68}
            />
            <HoloRadarGauge
              value={coreGripAvg}
              max={120}
              unit="%"
              label="Core / Grip"
              sublabel="TORQUE"
              colorHex="#f59e0b"
              size={68}
            />
          </div>
        </div>

        {/* Main 3-Column Reference-Inspired Holographic Console */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Left Column: Spinal Core Cross-Section + Priority Weaknesses */}
          <div className="xl:col-span-3 space-y-3">
            <HoloSpinalCoreScanner
              accentHex={overallStyle.hex}
              headline="Biometric Frame Core"
              metricLabel="Comparable Cohort"
              metricValue={`${report.overallStrengthScore}%`}
              bullets={[
                `Height: ${editing ? height : plan.height} (${report.heightInches}")`,
                `Weight: ${report.weightLbs} lbs · BMI ${report.bmi}`,
                `Status: ${report.priorityWeaknesses.length === 0 ? 'All groups proficient' : `${report.priorityWeaknesses.length} targets below avg`}`,
              ]}
            />

            <HoloCornerFrame title="Priority Deficiencies" badge={`${report.priorityWeaknesses.length} FLAGGED`}>
              {report.priorityWeaknesses.length === 0 ? (
                <p className="text-xs text-emerald-300 font-mono">
                  All 8 muscle groups meet or exceed comparable athlete averages!
                </p>
              ) : (
                <div className="space-y-2">
                  {report.priorityWeaknesses.map((m) => {
                    const st = POWER_TIER_COLORS[m.tier];
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => selectMuscleAndFocus(m.id)}
                        className="w-full text-left rounded-lg bg-[#020a18]/90 border border-cyan-500/20 hover:border-cyan-400/60 p-2.5 transition"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-white flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: st.hex, boxShadow: `0 0 8px ${st.hex}` }}
                            />
                            {m.label}
                          </span>
                          <span className={`font-mono font-bold ${st.textClass}`}>{m.ratioPct}%</span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                          -{m.gapLbs} lbs vs {m.comparableAvgLbs} lbs avg
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="mt-2.5 pt-2 border-t border-cyan-500/15 flex items-center gap-1.5 text-[10px] text-amber-300/90">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>Tap any target to auto-rotate the 3D hologram.</span>
              </div>
            </HoloCornerFrame>
          </div>

          {/* Center Column: Full-Height Interactive 3D WebGL Holographic Human */}
          <div className="xl:col-span-5 relative rounded-xl border border-cyan-400/40 bg-[#010713] p-2 shadow-[0_0_38px_rgba(0,212,255,0.18)]">
            <span className="pointer-events-none absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-cyan-300 z-30" />
            <span className="pointer-events-none absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-cyan-300 z-30" />
            <span className="pointer-events-none absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-cyan-300 z-30" />
            <span className="pointer-events-none absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-cyan-300 z-30" />

            {/* Top View Preset Bar + Color Legend */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2">
              <div className="inline-flex rounded-lg bg-[#020a18] border border-cyan-400/35 p-0.5">
                {(
                  [
                    { id: 'front', label: 'Front' },
                    { id: 'back', label: 'Back' },
                    { id: 'threeQuarter', label: '3/4 Orbit' },
                  ] as const
                ).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setCameraView(v.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-mono font-bold transition ${
                      cameraView === v.id
                        ? 'bg-cyan-400 text-slate-950 shadow-[0_0_10px_rgba(56,246,255,0.6)]'
                        : 'text-cyan-200 hover:text-white'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 text-[10px] font-mono font-bold">
                <span className="text-emerald-300">● STRONG</span>
                <span className="text-amber-300">● SOLID</span>
                <span className="text-orange-300">● WORK</span>
                <span className="text-red-400">● PRIORITY</span>
              </div>
            </div>

            <BodyCompHologram3D
              heightLabel={editing ? height : plan.height}
              weightLbs={report.weightLbs}
              bmi={report.bmi}
              muscleTiers={muscleTiers}
              selectedMuscleId={selectedMuscleId}
              cameraView={cameraView}
              onSelectMuscle={selectMuscleAndFocus}
            />

            <div className="pt-2 px-2 flex items-center justify-between text-[10px] font-mono text-cyan-300/80">
              <span className="inline-flex items-center gap-1">
                <Rotate3D className="w-3.5 h-3.5" /> DRAG TO ORBIT 360° · CLICK MUSCLES
              </span>
              <span className="uppercase text-white font-bold">ACTIVE: {selectedMuscle?.label}</span>
            </div>
          </div>

          {/* Right Column: Selected Muscle Drilldown + Full 8-Muscle Strength Matrix */}
          <div className="xl:col-span-4 space-y-3">
            {selectedMuscle && (
              <HoloCornerFrame title="Muscle Group Telemetry" badge={`${selectedMuscle.ratioPct}% AVG`}>
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-white">{selectedMuscle.label}</h3>
                      <p className="text-[11px] font-mono text-cyan-300/80">{selectedMuscle.liftLabel}</p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-black font-mono border ${POWER_TIER_COLORS[selectedMuscle.tier].bgClass} ${POWER_TIER_COLORS[selectedMuscle.tier].textClass}`}
                    >
                      {selectedMuscle.tier.toUpperCase()}
                    </span>
                  </div>

                  <div className="rounded-lg bg-[#010814] border border-cyan-500/25 p-3 space-y-2 text-xs">
                    <div className="flex justify-between font-mono">
                      <span className="text-slate-400">ATHLETE 1RM:</span>
                      <span className="font-bold text-white">{selectedMuscle.currentLbs} lbs</span>
                    </div>
                    <div className="flex justify-between font-mono">
                      <span className="text-slate-400">COMPARABLE AVG:</span>
                      <span className="font-bold text-cyan-300">{selectedMuscle.comparableAvgLbs} lbs</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-900 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, selectedMuscle.ratioPct)}%`,
                          backgroundColor: POWER_TIER_COLORS[selectedMuscle.tier].hex,
                          boxShadow: `0 0 10px ${POWER_TIER_COLORS[selectedMuscle.tier].hex}`,
                        }}
                      />
                    </div>
                    <div className="text-[11px] text-slate-300">
                      {selectedMuscle.gapLbs > 0
                        ? `Needs +${selectedMuscle.gapLbs} lbs to match comparable ${editing ? height : plan.height} / ${report.weightLbs} lbs athlete average.`
                        : `Exceeds comparable athlete benchmark by +${selectedMuscle.currentLbs - selectedMuscle.comparableAvgLbs} lbs!`}
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    <strong className="text-cyan-300 font-mono uppercase text-[10px]">Baseball Impact: </strong>
                    {selectedMuscle.baseballImpact}
                  </p>

                  <div className="space-y-1.5">
                    <div className="text-[10px] font-mono font-bold uppercase text-emerald-300 flex items-center gap-1">
                      <Dumbbell className="w-3.5 h-3.5" /> Recommended Baseball Lifts
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedMuscle.recommendedExercises.map((ex) => (
                        <span
                          key={ex}
                          className="rounded-md bg-[#020c1e] border border-cyan-500/30 px-2 py-1 text-[11px] text-cyan-100"
                        >
                          {ex}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </HoloCornerFrame>
            )}

            <HoloCornerFrame title="8-Group Strength Matrix" badge="TAP TO SCAN">
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {report.muscles.map((m) => {
                  const st = POWER_TIER_COLORS[m.tier];
                  const active = selectedMuscleId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => selectMuscleAndFocus(m.id)}
                      className={`w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-xs border transition ${
                        active
                          ? 'bg-cyan-500/20 border-cyan-300/70 shadow-[0_0_12px_rgba(56,246,255,0.18)]'
                          : 'bg-[#020a18]/85 border-cyan-500/15 hover:border-cyan-400/40'
                      }`}
                    >
                      <span className="font-semibold text-white flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: st.hex, boxShadow: `0 0 6px ${st.hex}` }}
                        />
                        {m.label}
                      </span>
                      <span className={`font-mono font-bold ${st.textClass}`}>
                        {m.currentLbs}/{m.comparableAvgLbs} lbs
                      </span>
                    </button>
                  );
                })}
              </div>
            </HoloCornerFrame>
          </div>
        </div>

        {/* Bottom Luminous Telemetry Bar */}
        <HoloTelemetryBar
          leftLabel={`STRENGTH READINESS INDEX · ${report.overallStrengthScore}% OF COMPARABLE ATHLETE AVG`}
          rightLabel={`LOWER ${lowerAvg}% · UPPER ${upperAvg}% · CORE/GRIP ${coreGripAvg}%`}
          progressPct={Math.min(100, report.overallStrengthScore)}
          secondaryPct={Math.min(100, lowerAvg)}
        />
      </div>
    </div>
  );
};
