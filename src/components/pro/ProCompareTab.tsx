import React, { useMemo, useState } from 'react';
import { CheckCircle2, Layers, Pause, Play, SplitSquareHorizontal, Upload, Wrench } from 'lucide-react';
import type { ProReference, StudentProfile, VideoClip } from '../../types/domain';
import { BUILT_IN_PRO_MODELS, getBuiltInProModel } from '../../biomechanics/proModels';
import { evaluateMechanics } from '../../biomechanics/evaluators';
import { HologramScene } from '../hologram/HologramScene';

interface ProCompareTabProps {
  student: StudentProfile;
  video: VideoClip | null;
  customProRefs: ProReference[];
  isCoach: boolean;
  onSaveProReference: (ref: ProReference, blob?: Blob) => Promise<void>;
}

export const ProCompareTab: React.FC<ProCompareTabProps> = ({
  student,
  video,
  customProRefs,
  isCoach,
  onSaveProReference,
}) => {
  const mode = video?.mode ?? 'hitting';
  const hand = video?.handedness ?? student.bats;
  const availablePros = useMemo(() => {
    const builtIn = BUILT_IN_PRO_MODELS.filter((p) => p.mode === mode);
    const custom = customProRefs.filter((p) => p.mode === mode);
    return [...custom, ...builtIn];
  }, [customProRefs, mode]);

  const defaultPro = getBuiltInProModel(mode, hand);
  const [selectedProId, setSelectedProId] = useState<string>(defaultPro.id);
  const [viewMode, setViewMode] = useState<'side-by-side' | 'ghost'>('side-by-side');
  const [progressRatio, setProgressRatio] = useState(0.55);
  const [syncOffset, setSyncOffset] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  React.useEffect(() => {
    setSelectedProId(defaultPro.id);
  }, [defaultPro.id]);

  const selectedPro =
    availablePros.find((p) => p.id === selectedProId) ?? defaultPro;

  const studentReport = useMemo(() => {
    if (!video || !video.poseFrames.length) return null;
    return video.report ?? evaluateMechanics(video.mode, video.poseFrames, video.handedness, video.cameraAngle);
  }, [video]);

  // Animate synced playback across both student and pro frames
  React.useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setProgressRatio((prev) => (prev + dt * 0.35 >= 1 ? 0 : prev + dt * 0.35));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying]);

  const studentFrames = video?.poseFrames ?? [];
  const proFrames = selectedPro.poseFrames;

  const studentIdx = studentFrames.length
    ? Math.min(studentFrames.length - 1, Math.round(progressRatio * (studentFrames.length - 1)))
    : 0;
  const studentFrame = studentFrames[studentIdx];
  const proRatio = Math.max(0, Math.min(1, progressRatio + syncOffset));
  const proFrame = proFrames.length
    ? proFrames[Math.min(proFrames.length - 1, Math.round(proRatio * (proFrames.length - 1)))]
    : undefined;
  const activeStudentTiers = studentReport?.perFrameJointTiers[studentIdx];
  const activeStudentWeight = studentReport?.weightTimeline[studentIdx];

  const handleUploadProClip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const newRef: ProReference = {
      id: `pro-custom-${Date.now()}`,
      name: file.name.replace(/\.[^.]+$/, ''),
      subtitle: `Coach Pro Library · ${mode.toUpperCase()} (${hand})`,
      mode,
      handedness: hand,
      isBuiltIn: false,
      syncFrameSec: 0.9,
      poseFrames: defaultPro.poseFrames,
      benchmarkMetrics: defaultPro.benchmarkMetrics,
      keyPoints: defaultPro.keyPoints,
    };
    await onSaveProReference(newRef, file);
    setSelectedProId(newRef.id);
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="hud-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Pro Mechanics Comparison Lab</h2>
          <p className="text-xs text-slate-400">
            Synced frame-by-frame against Pro biomechanical benchmarks ({mode.toUpperCase()} · {hand})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select pro reference"
            value={selectedPro.id}
            onChange={(e) => setSelectedProId(e.target.value)}
            className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-semibold text-white"
          >
            {availablePros.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl bg-slate-900 border border-slate-700 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('side-by-side')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                viewMode === 'side-by-side' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              <SplitSquareHorizontal className="w-3.5 h-3.5" />
              Side-by-Side
            </button>
            <button
              type="button"
              onClick={() => setViewMode('ghost')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                viewMode === 'ghost' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Ghost Overlay
            </button>
          </div>

          {isCoach && (
            <label className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-semibold text-cyan-200 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Add Pro Clip</span>
              <input type="file" accept="video/*" onChange={handleUploadProClip} className="hidden" />
            </label>
          )}
        </div>
      </div>

      {/* Comparison Stage */}
      {viewMode === 'side-by-side' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl overflow-hidden border border-cyan-400/35 bg-[#050914] flex flex-col">
            <div className="px-4 py-2 bg-slate-950/90 border-b border-cyan-500/20 flex justify-between text-xs">
              <span className="font-bold text-cyan-300">STUDENT: {student.name}</span>
              <span className="font-mono text-slate-300">
                {studentReport ? `${studentReport.overallScore}% Transfer` : 'Load Clip'}
              </span>
            </div>
            <div className="h-[340px]">
              <HologramScene
                frame={studentFrame}
                mode={mode}
                handedness={hand}
                athleteWeightLbs={student.weightLbs}
                jointTiers={
                  studentReport?.perFrameJointTiers[
                    Math.min(
                      Math.max(0, (studentReport?.perFrameJointTiers.length ?? 1) - 1),
                      Math.round(progressRatio * ((studentReport?.perFrameJointTiers.length ?? 1) - 1))
                    )
                  ]
                }
                cameraPreset="match"
                compact
              />
            </div>
          </div>

          <div className="rounded-2xl overflow-hidden border border-amber-400/35 bg-[#050914] flex flex-col">
            <div className="px-4 py-2 bg-slate-950/90 border-b border-amber-500/20 flex justify-between text-xs">
              <span className="font-bold text-amber-300">PRO MODEL: {selectedPro.name}</span>
              <span className="font-mono text-emerald-300">
                {selectedPro.benchmarkMetrics.targetPowerScore}% Target
              </span>
            </div>
            <div className="h-[340px]">
              <HologramScene
                frame={proFrame}
                mode={mode}
                handedness={selectedPro.handedness}
                jointTiers={{
                  rearHip: 'green',
                  pelvisCore: 'green',
                  frontKnee: 'green',
                  shoulders: 'green',
                  handsArm: 'green',
                }}
                cameraPreset="match"
                compact
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl overflow-hidden border border-cyan-400/40 bg-[#050914]">
          <div className="px-4 py-2 bg-slate-950/90 border-b border-cyan-500/20 flex justify-between text-xs">
            <span className="font-bold text-cyan-300">
              BLUE = {student.name} · GOLD GHOST = {selectedPro.name}
            </span>
            <span className="text-slate-400">Drag to inspect 3D separation</span>
          </div>
          <div className="h-[400px]">
            <HologramScene
              frame={studentFrame}
              ghostProFrame={proFrame}
              mode={mode}
              handedness={hand}
              athleteWeightLbs={student.weightLbs}
              jointTiers={activeStudentTiers}
              rearLoadPct={activeStudentWeight?.rearPct}
              frontLoadPct={activeStudentWeight?.frontPct}
              cameraPreset="threeQuarter"
            />
          </div>
        </div>
      )}

      {/* Synced Playback Scrub Bar + Sync Offset */}
      <div className="hud-panel rounded-2xl p-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setIsPlaying((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold px-4 py-2 text-xs transition"
        >
          {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
          <span>{isPlaying ? 'Pause Sync' : 'Play Sync'}</span>
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={progressRatio}
          onChange={(e) => setProgressRatio(Number(e.target.value))}
          className="diamond-scrub flex-1 min-w-[160px]"
        />
        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300">
          <span>Sync Offset:</span>
          <input
            type="range"
            min={-0.25}
            max={0.25}
            step={0.01}
            value={syncOffset}
            onChange={(e) => setSyncOffset(Number(e.target.value))}
            className="w-20 accent-amber-400"
          />
        </label>
        <span className="text-xs font-mono text-cyan-300 w-16 text-right">
          {Math.round(progressRatio * 100)}% Rep
        </span>
      </div>

      {/* Coaching Diff Cards: What Pro Does Right vs Where Student Can Improve */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="hud-panel rounded-2xl p-5 border-emerald-500/30 space-y-2.5">
          <h3 className="text-sm font-bold text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            What the Pro Does Right ({selectedPro.name})
          </h3>
          <ul className="space-y-2 text-xs text-slate-200">
            {selectedPro.keyPoints.map((pt, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                <span>{pt}</span>
              </li>
            ))}
          </ul>
          <div className="pt-2 border-t border-slate-800 grid grid-cols-3 gap-2 text-center text-[11px]">
            <div className="rounded-lg bg-slate-900 p-2">
              <div className="text-slate-400">Rear Load</div>
              <div className="font-bold text-emerald-300 font-mono">
                {selectedPro.benchmarkMetrics.peakRearLoadPct}%
              </div>
            </div>
            <div className="rounded-lg bg-slate-900 p-2">
              <div className="text-slate-400">Front Transfer</div>
              <div className="font-bold text-emerald-300 font-mono">
                {selectedPro.benchmarkMetrics.contactFrontLoadPct}%
              </div>
            </div>
            <div className="rounded-lg bg-slate-900 p-2">
              <div className="text-slate-400">X-Factor</div>
              <div className="font-bold text-emerald-300 font-mono">
                {selectedPro.benchmarkMetrics.hipShoulderSeparationDeg}°
              </div>
            </div>
          </div>
        </div>

        <div className="hud-panel rounded-2xl p-5 border-amber-500/30 space-y-2.5">
          <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
            <Wrench className="w-4 h-4" />
            Where {student.name} Can Improve
          </h3>
          {studentReport && studentReport.studentImprovements.length > 0 ? (
            <ul className="space-y-2 text-xs text-slate-200">
              {studentReport.studentImprovements.map((imp, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                  <span>{imp}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-emerald-300">
              All major mechanical checkpoints are currently in the Green optimal zone! Keep locking in consistency.
            </p>
          )}
          {studentReport && (
            <div className="pt-2 border-t border-slate-800 grid grid-cols-3 gap-2 text-center text-[11px]">
              <div className="rounded-lg bg-slate-900 p-2">
                <div className="text-slate-400">Student Load</div>
                <div className="font-bold text-cyan-300 font-mono">{studentReport.peakRearLoadPct}%</div>
              </div>
              <div className="rounded-lg bg-slate-900 p-2">
                <div className="text-slate-400">Front Shift</div>
                <div className="font-bold text-cyan-300 font-mono">{studentReport.contactFrontLoadPct}%</div>
              </div>
              <div className="rounded-lg bg-slate-900 p-2">
                <div className="text-slate-400">X-Factor</div>
                <div className="font-bold text-cyan-300 font-mono">
                  {studentReport.hipShoulderSeparationDeg}°
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
