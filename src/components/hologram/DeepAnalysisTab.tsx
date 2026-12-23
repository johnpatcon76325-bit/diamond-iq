import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, AlertTriangle, Box, Eye, ScanLine, UserCheck } from 'lucide-react';
import type { MarkupStroke, VideoClip } from '../../types/domain';
import { evaluateMechanics } from '../../biomechanics/evaluators';
import { BottomControlDock } from '../video/BottomControlDock';
import { SPenCanvas } from '../video/SPenCanvas';
import { HologramScene, type HologramCameraPreset } from './HologramScene';
import { VideoDigitalizedStage } from './VideoDigitalizedStage';
import { DeepAnalysisHumanStage } from './DeepAnalysisHumanStage';
import {
  HoloCornerFrame,
  HoloRadarGauge,
  HoloSpinalCoreScanner,
  HoloTelemetryBar,
} from './SciFiHudWidgets';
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
  const [renderMode, setRenderMode] = useState<'holo-human' | 'digitalized-video' | '3d-hologram'>(
    isRealVideo ? 'digitalized-video' : 'holo-human'
  );
  const [cameraPreset, setCameraPreset] = useState<HologramCameraPreset>('threeQuarter');
  // 0 = pure dark-void glowing hologram (exact reference style), up to 0.55 = subtle X-Ray video backdrop
  const [backdropBlend, setBackdropBlend] = useState<number>(0.12);
  const timeRef = useRef(currentTimeSec);
  timeRef.current = currentTimeSec;

  useEffect(() => {
    setRenderMode(isRealVideo ? 'digitalized-video' : 'holo-human');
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
      <div className="holo-lab-stage holo-grid-bg rounded-2xl p-10 text-center space-y-3">
        <Activity className="w-10 h-10 mx-auto text-cyan-400" />
        <h3 className="text-lg font-bold text-white">No Deep Analysis Generated Yet</h3>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          Open a clip in the <strong>Video</strong> tab and tap <strong>Run Deep Analysis</strong> to digitalize the player’s actual swing or throw into the glowing holographic power-transfer lab.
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

  const activePhase =
    [...report.phases].reverse().find((p) => currentTimeSec >= p.timeSec - 0.04) ?? report.phases[0];
  const overallStyle = POWER_TIER_COLORS[report.overallTier];

  return (
    <div className="space-y-3">
      {/* Tracking Quality Warning Banner (protects coach from wide/stadium low-visibility clips) */}
      {report.trackingWarning && (
        <div className="rounded-xl bg-amber-500/15 border border-amber-400/45 px-4 py-2.5 flex items-start gap-3 text-xs text-amber-100">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-amber-200">
              Tracking Quality {report.trackingQualityPct ?? 0}% —{' '}
            </span>
            {report.trackingWarning}
          </div>
        </div>
      )}

      {/* Cinema-Grade Dark Sci-Fi Holographic Biomechanics Lab */}
      <div className="holo-lab-stage holo-grid-bg rounded-2xl p-3.5 space-y-3">
        {/* Top Radar Telemetry Strip (inspired by reference HUD dials) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-cyan-400/20">
          <div className="flex items-center gap-3">
            <div className="px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-400/40">
              <div className="text-[9px] font-mono uppercase tracking-[0.2em] text-cyan-300">
                DIAMONDIQ KINETIC LAB
              </div>
              <div className="text-xs font-bold text-white uppercase tracking-wider">
                {video.title} · {report.mode} ({video.handedness}H)
              </div>
            </div>
            {activePhase && (
              <div className="hidden sm:block px-3 py-1.5 rounded-lg bg-slate-950/80 border border-cyan-500/25">
                <div className="text-[9px] font-mono uppercase text-slate-400">ACTIVE PHASE</div>
                <div className="text-xs font-mono font-bold text-cyan-200">{activePhase.label}</div>
              </div>
            )}
          </div>

          {/* 4 Live Rotating Radar Gauges (compact so stage + controls sit on one screen) */}
          <div className="flex items-center gap-3">
            <HoloRadarGauge
              value={report.overallScore}
              unit="%"
              label="Power"
              sublabel={report.overallTier}
              colorHex={overallStyle.hex}
              size={54}
            />
            <HoloRadarGauge
              value={activeWeight.rearPct}
              unit="%"
              label="Rear"
              sublabel="BACK"
              colorHex="#38f6ff"
              size={54}
            />
            <HoloRadarGauge
              value={activeWeight.frontPct}
              unit="%"
              label="Front"
              sublabel="LEAD"
              colorHex="#22c55e"
              size={54}
            />
            <HoloRadarGauge
              value={report.hipShoulderSeparationDeg}
              max={60}
              unit="°"
              label="Coil"
              sublabel="SEP"
              colorHex="#a78bfa"
              size={54}
            />
          </div>
        </div>

        {/* 3-Column Holographic Lab Console */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
          {/* Left Console: Circular Spinal/Kinetic Core Scanner + Weight Transfer Curve */}
          <div className="xl:col-span-3 space-y-3">
            <HoloSpinalCoreScanner
              accentHex={overallStyle.hex}
              headline="Kinetic Chain Core"
              metricLabel="Live Sequence Readout"
              metricValue={`${report.overallScore}%`}
              bullets={[
                `Peak Rear Load: ${report.peakRearLoadPct}%`,
                `Contact Front Load: ${report.contactFrontLoadPct}%`,
                `Hip-Shoulder Coil: ${report.hipShoulderSeparationDeg}°`,
              ]}
            />

            <HoloCornerFrame title="Weight Transfer Curve" badge={`${activeWeight.frontPct}% FRONT`}>
              <div className="space-y-2.5">
                <div className="space-y-1.5">
                  <div>
                    <div className="flex justify-between text-[11px] font-mono mb-0.5">
                      <span className="text-slate-300">REAR FOOT</span>
                      <span className="font-bold text-cyan-300">{activeWeight.rearPct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-950 border border-cyan-500/20 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-300 transition-all duration-75"
                        style={{ width: `${activeWeight.rearPct}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] font-mono mb-0.5">
                      <span className="text-slate-300">FRONT TRANSFER</span>
                      <span className="font-bold text-emerald-300">{activeWeight.frontPct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-950 border border-cyan-500/20 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-75"
                        style={{ width: `${activeWeight.frontPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Neon Waveform Graph */}
                <div className="rounded-lg bg-[#010814] border border-cyan-500/25 p-2">
                  <svg viewBox="0 0 220 82" className="w-full h-20">
                    <line x1="0" y1="41" x2="220" y2="41" stroke="rgba(56,224,255,0.16)" strokeDasharray="3 3" />
                    <polyline
                      fill="none"
                      stroke="#38f6ff"
                      strokeWidth="2.2"
                      style={{ filter: 'drop-shadow(0 0 5px #38f6ff)' }}
                      points={report.weightTimeline
                        .map((w, i) => {
                          const x = (i / Math.max(1, report.weightTimeline.length - 1)) * 220;
                          const y = 76 - (w.frontPct / 100) * 68;
                          return `${x},${y}`;
                        })
                        .join(' ')}
                    />
                    <line x1={ratio * 220} y1="2" x2={ratio * 220} y2="80" stroke="#f59e0b" strokeWidth="1.8" />
                    <circle
                      cx={ratio * 220}
                      cy={76 - (activeWeight.frontPct / 100) * 68}
                      r="3.5"
                      fill="#ffffff"
                      stroke="#38f6ff"
                      strokeWidth="1.5"
                    />
                  </svg>
                </div>

                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>TRACKING {report.trackingQualityPct ?? 92}%</span>
                  <span className="uppercase text-cyan-300">CONF: {report.confidence}</span>
                </div>
              </div>
            </HoloCornerFrame>
          </div>

          {/* Center Main Holographic Stage + Controls Glued Directly Underneath (No Scrolling Needed!) */}
          <div className="xl:col-span-6 relative rounded-xl overflow-hidden border border-cyan-400/40 flex flex-col bg-[#010611] shadow-[0_0_32px_rgba(0,212,255,0.16)]">
            {/* Corner L-brackets on stage */}
            <span className="pointer-events-none absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-cyan-300 z-30" />
            <span className="pointer-events-none absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-cyan-300 z-30" />

            {/* Viewport Container (sized so video/hologram + Play/Rewind/Slider all fit on one screen!) */}
            <div className="relative h-[370px] sm:h-[420px]">

            {/* Mode & Camera HUD Bar */}
            <div className="absolute top-3 left-3 z-30 flex flex-wrap items-center gap-1 rounded-lg bg-[#020a18]/90 border border-cyan-400/40 p-1 backdrop-blur">
              {isRealVideo && (
                <button
                  type="button"
                  onClick={() => setRenderMode('digitalized-video')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono font-bold transition ${
                    renderMode === 'digitalized-video'
                      ? 'bg-cyan-400 text-slate-950 shadow-[0_0_12px_rgba(56,246,255,0.65)]'
                      : 'text-cyan-200 hover:text-white'
                  }`}
                >
                  <ScanLine className="w-3.5 h-3.5" />
                  1:1 Real Video
                </button>
              )}
              <button
                type="button"
                onClick={() => setRenderMode('holo-human')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono font-bold transition ${
                  renderMode === 'holo-human'
                    ? 'bg-cyan-400 text-slate-950 shadow-[0_0_12px_rgba(56,246,255,0.65)]'
                    : 'text-cyan-200 hover:text-white'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                Holo Human
              </button>
              <button
                type="button"
                onClick={() => setRenderMode('3d-hologram')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono font-bold transition ${
                  renderMode === '3d-hologram'
                    ? 'bg-cyan-400 text-slate-950 shadow-[0_0_12px_rgba(56,246,255,0.65)]'
                    : 'text-cyan-200 hover:text-white'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                3D Orbit
              </button>

              {renderMode === '3d-hologram' && (
                <>
                  <span className="w-px h-4 bg-cyan-500/30 mx-0.5" />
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
                      className={`px-2 py-1 rounded text-[10px] font-mono font-bold transition ${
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

            {/* Continuous Power-Transfer Gradient Legend Top-Right */}
            <div className="absolute top-3 right-3 z-30 hidden sm:flex items-center gap-2 rounded-lg bg-[#020a18]/90 border border-cyan-400/30 px-2.5 py-1.5 text-[9px] font-mono font-bold">
              <span className="text-red-400">LOSS</span>
              <span
                className="w-20 h-2 rounded-full inline-block"
                style={{
                  background:
                    'linear-gradient(90deg, #ef3030 0%, #f97316 34%, #eec612 67%, #18d666 100%)',
                }}
              />
              <span className="text-emerald-300">OPTIMAL</span>
            </div>

              {renderMode === 'digitalized-video' && resolvedVideoUrl ? (
                <VideoDigitalizedStage
                  clipId={video.id}
                  videoUrl={resolvedVideoUrl}
                  currentTimeSec={currentTimeSec}
                  frame={activeFrame}
                  report={report}
                  activeWeight={activeWeight}
                  activeJointTiers={activeJointTiers}
                  handedness={video.handedness}
                  backdropBlend={backdropBlend}
                />
              ) : renderMode === 'holo-human' ? (
                <DeepAnalysisHumanStage
                  frame={activeFrame}
                  report={report}
                  mode={video.mode}
                  handedness={video.handedness}
                  activeWeight={activeWeight}
                  activeJointTiers={activeJointTiers}
                />
              ) : (
                <HologramScene
                  frame={activeFrame}
                  mode={video.mode}
                  handedness={video.handedness}
                  athleteWeightLbs={athleteWeightLbs}
                  jointTiers={activeJointTiers}
                  zoneScores={Object.fromEntries(
                    report.jointDiagnostics.map((d) => [d.zone, d.score])
                  ) as Record<'rearHip' | 'pelvisCore' | 'frontKnee' | 'shoulders' | 'handsArm', number>}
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

            <div className="bg-[#020917] border-t border-cyan-400/25 px-3.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-cyan-200/80">
              <span>
                {renderMode === 'digitalized-video'
                  ? '1:1 SILHOUETTE HOLOGRAM · REAL VIDEO MIMIC'
                  : renderMode === 'holo-human'
                    ? 'VOLUMETRIC HOLO ATHLETE · LIVE POSE RIG'
                    : '3D METRIC HOLOGRAM · DRAG TO ORBIT 360°'}
              </span>
              <div className="flex items-center gap-3">
                {renderMode === 'digitalized-video' && (
                  <label className="inline-flex items-center gap-1.5 text-cyan-200">
                    <span>VIDEO BG:</span>
                    <input
                      type="range"
                      min={0}
                      max={0.55}
                      step={0.05}
                      value={backdropBlend}
                      onChange={(e) => setBackdropBlend(Number(e.target.value))}
                      className="w-20 accent-cyan-400"
                    />
                  </label>
                )}
                <span className="text-cyan-300 font-bold">
                  FRM {String(frameIdx + 1).padStart(2, '0')}/{frames.length}
                </span>
              </div>
            </div>

            {/* Play, Rewind, Slow-Mo, Slider & S-Pen Controls Directly Under Video/Hologram! */}
            <BottomControlDock
              compact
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

          {/* Right Console: Power-Loss Diagnostic Matrix & Priority Coaching Cue */}
          <div className="xl:col-span-3 space-y-3">
            <HoloCornerFrame title="Joint Power Diagnostics" badge={overallStyle.label}>
              <div className="space-y-2">
                {report.jointDiagnostics.map((d) => {
                  const st = POWER_TIER_COLORS[d.tier];
                  return (
                    <div
                      key={d.zone}
                      className="rounded-lg bg-[#020a18]/90 border border-cyan-500/20 p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{
                              backgroundColor: st.hex,
                              boxShadow: `0 0 8px ${st.hex}`,
                            }}
                          />
                          {d.label}
                        </span>
                        <span className={`text-xs font-mono font-bold ${st.textClass}`}>{d.score}%</span>
                      </div>
                      <div className="mt-1.5 h-1 rounded-full bg-slate-900 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${d.score}%`, backgroundColor: st.hex }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 leading-snug">{d.cue}</p>
                    </div>
                  );
                })}
              </div>
            </HoloCornerFrame>

            <HoloCornerFrame title="Priority Fix" badge="COACH CUE">
              <p className="text-xs text-amber-100 leading-relaxed">{report.priorityFix}</p>
            </HoloCornerFrame>
          </div>
        </div>

        {/* Bottom Luminous Telemetry Bar (signature glowing orb bar from reference HUD) */}
        <HoloTelemetryBar
          leftLabel={`SEQUENCE PROGRESS · ${currentTimeSec.toFixed(2)}s / ${video.durationSec.toFixed(2)}s`}
          rightLabel={`REAR ${activeWeight.rearPct}% → FRONT ${activeWeight.frontPct}%`}
          progressPct={ratio * 100}
          secondaryPct={activeWeight.frontPct}
        />
      </div>
    </div>
  );
};
