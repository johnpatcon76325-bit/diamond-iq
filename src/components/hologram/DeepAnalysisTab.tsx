import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, AlertTriangle, Box, Eye, Gauge, ScanLine, ShieldCheck } from 'lucide-react';
import type { MarkupStroke, VideoClip } from '../../types/domain';
import { evaluateMechanics } from '../../biomechanics/evaluators';
import { BottomControlDock } from '../video/BottomControlDock';
import { SPenCanvas } from '../video/SPenCanvas';
import { HologramScene, type HologramCameraPreset } from './HologramScene';
import { VideoDigitalizedStage } from './VideoDigitalizedStage';
import { findNearestFrameIndex, POWER_TIER_COLORS } from './hologramUtils';

interface DeepAnalysisTabProps {
  video: VideoClip | null;
  resolvedVideoUrl?: string;
  athleteWeightLbs?: number;
  currentTimeSec: number;
  isPlaying: boolean;
  playbackRate: number;
  drawMode: boolean;
  isCoach: boolean;
  onTimeChange: (timeSec: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onPlaybackRateChange: (rate: number) => void;
  onToggleDraw: () => void;
  onAddStroke: (stroke: MarkupStroke) => void;
  onUndoStroke: () => void;
  onClearStrokes: () => void;
  onSwitchToVideo: () => void;
}

export const DeepAnalysisTab: React.FC<DeepAnalysisTabProps> = ({
  video,
  resolvedVideoUrl,
  athleteWeightLbs = 175,
  currentTimeSec,
  isPlaying,
  playbackRate,
  drawMode,
  onTimeChange,
  onPlayingChange,
  onPlaybackRateChange,
  onToggleDraw,
  onAddStroke,
  onUndoStroke,
  onClearStrokes,
  onSwitchToVideo,
}) => {
  const isRealVideo = Boolean(resolvedVideoUrl && !resolvedVideoUrl.startsWith('sample://'));
  const [renderMode, setRenderMode] = useState<'digitalized-video' | '3d-hologram'>(
    isRealVideo ? 'digitalized-video' : '3d-hologram'
  );
  const [cameraPreset, setCameraPreset] = useState<HologramCameraPreset>('threeQuarter');
  const [xrayIntensity, setXrayIntensity] = useState<number>(0.72);
  const timeRef = useRef(currentTimeSec);
  timeRef.current = currentTimeSec;

  useEffect(() => {
    setRenderMode(isRealVideo ? 'digitalized-video' : '3d-hologram');
  }, [video?.id, isRealVideo]);

  // Drive live hologram playback clock directly inside Deep Analysis when Play is active
  useEffect(() => {
    if (!isPlaying || !video || video.poseFrames.length === 0) return;
    const minT = video.poseFrames[0].timeSec;
    const maxT = video.poseFrames[video.poseFrames.length - 1].timeSec || video.durationSec;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = ((now - last) / 1000) * playbackRate;
      last = now;
      const next = timeRef.current + dt;
      const looped = next >= maxT ? minT : Number(next.toFixed(3));
      timeRef.current = looped;
      onTimeChange(looped);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, playbackRate, video?.id, video?.durationSec, onTimeChange]);

  const report = useMemo(() => {
    if (!video) return null;
    if (video.report) return video.report;
    if (video.poseFrames.length > 0) {
      return evaluateMechanics(video.mode, video.poseFrames, video.handedness, video.cameraAngle);
    }
    return null;
  }, [video]);

  if (!video || !report || video.poseFrames.length === 0) {
    return (
      <div className="hud-panel rounded-2xl p-10 text-center space-y-3">
        <Activity className="w-10 h-10 mx-auto text-cyan-400" />
        <h3 className="text-lg font-bold text-white">No Deep Analysis Generated Yet</h3>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          Open a clip in the <strong>Video</strong> tab and tap <strong>Run Deep Analysis</strong> to transform the student’s actual swing or throw into the glowing 3D holographic power-transfer model.
        </p>
        <button
          type="button"
          onClick={onSwitchToVideo}
          className="rounded-xl bg-cyan-500 text-slate-950 font-bold px-5 py-2.5 text-sm hover:bg-cyan-400 transition"
        >
          Go to Video Tab
        </button>
      </div>
    );
  }

  const frames = video.poseFrames;
  const frameIdx = findNearestFrameIndex(frames, currentTimeSec);
  const ratio = frames.length > 1 ? frameIdx / (frames.length - 1) : 0;
  const activeFrame = frames[frameIdx];
  const activeWeight = report.weightTimeline[frameIdx] ?? {
    timeSec: currentTimeSec,
    rearPct: 50,
    frontPct: 50,
    comX: 0.5,
    transferVelocity: 0,
    confidence: report.confidence,
  };
  const activeJointTiers = report.perFrameJointTiers[frameIdx];

  // Active phase label based on scrub time
  const activePhase =
    [...report.phases].reverse().find((p) => currentTimeSec >= p.timeSec - 0.04) ?? report.phases[0];
  const overallStyle = POWER_TIER_COLORS[report.overallTier];

  return (
    <div className="space-y-3">
      {/* Tracking Quality Warning Banner (protects coach from wide/stadium low-visibility clips) */}
      {report.trackingWarning && (
        <div className="rounded-2xl bg-amber-500/15 border border-amber-400/45 px-4 py-3 flex items-start gap-3 text-xs text-amber-100">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-amber-200">
              Tracking Quality {report.trackingQualityPct ?? 0}% —{' '}
            </span>
            {report.trackingWarning}
          </div>
        </div>
      )}

      {/* Futuristic Dark Sci-Fi HUD Stage */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Left HUD: Weight Load & Transfer Curve */}
        <div className="xl:col-span-3 hud-panel rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-widest text-cyan-300 flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5" />
              Weight Load & Shift
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-cyan-500/30 text-cyan-200 uppercase">
              {report.mode}
            </span>
          </div>

          {/* Rear vs Front Foot Load Bars */}
          <div className="space-y-2.5">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300 font-semibold">Rear Foot Load</span>
                <span className="font-mono font-bold text-cyan-300">{activeWeight.rearPct}%</span>
              </div>
              <div className="h-3 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-400 transition-all duration-75"
                  style={{ width: `${activeWeight.rearPct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300 font-semibold">Front Foot Transfer</span>
                <span className="font-mono font-bold text-emerald-300">{activeWeight.frontPct}%</span>
              </div>
              <div className="h-3 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-75"
                  style={{ width: `${activeWeight.frontPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Scrub-Synced Weight Transfer Curve SVG */}
          <div className="rounded-xl bg-slate-950/80 border border-cyan-500/20 p-2.5">
            <div className="flex justify-between text-[10px] text-slate-400 mb-1 font-mono">
              <span>WEIGHT TRANSFER CURVE</span>
              <span>FRONT %</span>
            </div>
            <svg viewBox="0 0 220 90" className="w-full h-24">
              <line x1="0" y1="45" x2="220" y2="45" stroke="rgba(148,163,184,0.18)" strokeDasharray="3 3" />
              <polyline
                fill="none"
                stroke="#00E5FF"
                strokeWidth="2.5"
                points={report.weightTimeline
                  .map((w, i) => {
                    const x = (i / Math.max(1, report.weightTimeline.length - 1)) * 220;
                    const y = 85 - (w.frontPct / 100) * 78;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
              {/* Playhead vertical marker */}
              <line
                x1={ratio * 220}
                y1="2"
                x2={ratio * 220}
                y2="88"
                stroke="#F59E0B"
                strokeWidth="2"
              />
            </svg>
          </div>

          {/* Key Biomechanics Telemetry */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
              <div className="text-[10px] text-slate-400">Peak Rear Load</div>
              <div className="text-base font-extrabold text-cyan-200 font-mono">
                {report.peakRearLoadPct}%
              </div>
            </div>
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
              <div className="text-[10px] text-slate-400">Hip-Sh Separation</div>
              <div className="text-base font-extrabold text-cyan-200 font-mono">
                {report.hipShoulderSeparationDeg}°
              </div>
            </div>
          </div>

          {activePhase && (
            <div className="rounded-xl bg-cyan-500/10 border border-cyan-400/35 px-3 py-2 flex items-center justify-between text-xs">
              <span className="text-slate-300">Active Phase</span>
              <span className="font-bold text-cyan-200">{activePhase.label}</span>
            </div>
          )}

          <div className="text-[10px] text-slate-500 flex items-center justify-between">
            <span>Optical 2D/3D Estimate</span>
            <span className="uppercase font-mono text-slate-400">Confidence: {report.confidence}</span>
          </div>
        </div>

        {/* Center Stage: 1:1 Pixel-Locked Digitalized Athlete OR 360° 3D Hologram */}
        <div className="xl:col-span-6 relative rounded-2xl overflow-hidden border border-cyan-400/35 min-h-[440px] flex flex-col bg-[#040812]">
          {/* Mode & Camera HUD Bar */}
          <div className="absolute top-3 left-3 z-30 flex flex-wrap items-center gap-1 rounded-xl bg-slate-950/88 border border-cyan-400/35 p-1 backdrop-blur">
            {isRealVideo && (
              <button
                type="button"
                onClick={() => setRenderMode('digitalized-video')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                  renderMode === 'digitalized-video'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <ScanLine className="w-3.5 h-3.5" />
                Digitalize Video (1:1)
              </button>
            )}
            <button
              type="button"
              onClick={() => setRenderMode('3d-hologram')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                renderMode === '3d-hologram'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              3D Hologram
            </button>

            {renderMode === '3d-hologram' && (
              <>
                <span className="w-px h-4 bg-slate-700 mx-0.5" />
                <Eye className="w-3.5 h-3.5 text-cyan-400 mx-0.5" />
                {(
                  [
                    { id: 'match', label: 'Side' },
                    { id: 'threeQuarter', label: '3/4' },
                    { id: 'front', label: 'Front' },
                    { id: 'overhead', label: 'Top' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setCameraPreset(p.id)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold transition ${
                      cameraPreset === p.id
                        ? 'bg-cyan-500/30 text-cyan-100 border border-cyan-400/50'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </>
            )}
          </div>

          {/* Color Legend Top-Right */}
          <div className="absolute top-3 right-3 z-30 hidden sm:flex items-center gap-2 rounded-xl bg-slate-950/85 border border-slate-800 px-2.5 py-1.5 text-[10px] font-bold">
            <span className="flex items-center gap-1 text-emerald-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400" /> Optimal
            </span>
            <span className="flex items-center gap-1 text-amber-300">
              <span className="w-2 h-2 rounded-full bg-amber-400" /> Mild
            </span>
            <span className="flex items-center gap-1 text-orange-300">
              <span className="w-2 h-2 rounded-full bg-orange-500" /> Mod Leak
            </span>
            <span className="flex items-center gap-1 text-red-300">
              <span className="w-2 h-2 rounded-full bg-red-500" /> Power Loss
            </span>
          </div>

          <div className="flex-1 relative">
            {renderMode === 'digitalized-video' && resolvedVideoUrl ? (
              <VideoDigitalizedStage
                videoUrl={resolvedVideoUrl}
                currentTimeSec={currentTimeSec}
                frame={activeFrame}
                report={report}
                activeWeight={activeWeight}
                activeJointTiers={activeJointTiers}
                handedness={video.handedness}
                xrayIntensity={xrayIntensity}
              />
            ) : (
              <HologramScene
                frame={activeFrame}
                mode={video.mode}
                handedness={video.handedness}
                athleteWeightLbs={athleteWeightLbs}
                jointTiers={activeJointTiers}
                rearLoadPct={activeWeight.rearPct}
                frontLoadPct={activeWeight.frontPct}
                cameraPreset={cameraPreset}
              />
            )}

            <SPenCanvas
              active={drawMode}
              strokes={video.markups}
              currentTimeSec={currentTimeSec}
              durationSec={video.durationSec}
              onAddStroke={onAddStroke}
              onUndo={onUndoStroke}
              onClear={onClearStrokes}
            />
          </div>

          <div className="bg-slate-950/95 border-t border-cyan-500/20 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>
              {renderMode === 'digitalized-video'
                ? `1:1 Pixel-Locked X-Ray Digitalization · Tracking ${report.trackingQualityPct ?? 90}%`
                : 'Sculpted 3D Athlete Hologram · Drag to rotate 360°'}
            </span>
            <div className="flex items-center gap-3">
              {renderMode === 'digitalized-video' && (
                <label className="inline-flex items-center gap-1.5 text-[10px] text-cyan-200 font-semibold">
                  <span>X-Ray Depth:</span>
                  <input
                    type="range"
                    min={0.15}
                    max={1}
                    step={0.05}
                    value={xrayIntensity}
                    onChange={(e) => setXrayIntensity(Number(e.target.value))}
                    className="w-20 accent-cyan-400"
                  />
                </label>
              )}
              <span className="font-mono text-cyan-300">FRAME {frameIdx + 1}/{frames.length}</span>
            </div>
          </div>
        </div>

        {/* Right HUD: Power Efficiency Score & Joint Power-Loss Markers */}
        <div className="xl:col-span-3 hud-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-widest text-cyan-300">
              Power Loss Diagnostics
            </span>
            <ShieldCheck className="w-4 h-4 text-cyan-400" />
          </div>

          {/* Overall Efficiency Badge */}
          <div className={`rounded-2xl border p-3.5 flex items-center justify-between ${overallStyle.bgClass}`}>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-200 font-semibold">
                Power Transfer Score
              </div>
              <div className={`text-xs font-bold ${overallStyle.textClass}`}>{overallStyle.label}</div>
            </div>
            <div className="text-3xl font-black text-white font-mono">{report.overallScore}%</div>
          </div>

          {/* Per-Joint Diagnostic Cards */}
          <div className="space-y-2">
            {report.jointDiagnostics.map((d) => {
              const st = POWER_TIER_COLORS[d.tier];
              return (
                <div key={d.zone} className="rounded-xl bg-slate-900/85 border border-slate-800 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: st.hex }} />
                      {d.label}
                    </span>
                    <span className={`text-xs font-mono font-bold ${st.textClass}`}>{d.score}%</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">{d.cue}</p>
                </div>
              );
            })}
          </div>

          {/* Priority Fix */}
          <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 p-3 text-xs">
            <div className="font-bold text-amber-300 flex items-center gap-1.5 mb-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              Priority Coaching Focus
            </div>
            <p className="text-slate-200 leading-relaxed">{report.priorityFix}</p>
          </div>
        </div>
      </div>

      {/* Shared Intuitive Bottom Controls */}
      <BottomControlDock
        isPlaying={isPlaying}
        currentTimeSec={currentTimeSec}
        durationSec={video.durationSec}
        playbackRate={playbackRate}
        drawMode={drawMode}
        isRecordingVoiceover={false}
        voiceoverElapsedSec={0}
        phases={report.phases}
        activeView="deep-analysis"
        canRecordVoiceover={false}
        onTogglePlay={() => onPlayingChange(!isPlaying)}
        onRewind={() => onTimeChange(Math.max(0, currentTimeSec - 0.5))}
        onStepFrame={(dir) =>
          onTimeChange(Math.max(0, Math.min(video.durationSec, currentTimeSec + dir * 0.04)))
        }
        onSeek={onTimeChange}
        onChangeRate={onPlaybackRateChange}
        onToggleDraw={onToggleDraw}
        onToggleVoiceover={() => undefined}
        onSwitchView={(target) => {
          if (target === 'video') onSwitchToVideo();
        }}
      />
    </div>
  );
};
