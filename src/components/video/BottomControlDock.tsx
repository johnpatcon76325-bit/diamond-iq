import React from 'react';
import {
  Activity,
  Gauge,
  Mic,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
  Video,
} from 'lucide-react';
import type { PhaseMarker, PowerTier } from '../../types/domain';

interface BottomControlDockProps {
  isPlaying: boolean;
  currentTimeSec: number;
  durationSec: number;
  playbackRate: number;
  drawMode: boolean;
  isRecordingVoiceover: boolean;
  voiceoverElapsedSec: number;
  phases?: PhaseMarker[];
  activeView: 'video' | 'deep-analysis';
  canRecordVoiceover: boolean;
  compact?: boolean;
  onTogglePlay: () => void;
  onRewind: () => void;
  onStepFrame: (dir: -1 | 1) => void;
  onSeek: (timeSec: number) => void;
  onChangeRate: (rate: number) => void;
  onToggleDraw: () => void;
  onToggleVoiceover: () => void;
  onSwitchView: (target: 'video' | 'deep-analysis') => void;
}

const SPEEDS = [1, 0.5, 0.25, 0.1];

const TIER_DOT: Record<PowerTier, string> = {
  green: 'bg-emerald-400',
  yellow: 'bg-amber-400',
  orange: 'bg-orange-500',
  red: 'bg-red-500',
};

export const BottomControlDock: React.FC<BottomControlDockProps> = ({
  isPlaying,
  currentTimeSec,
  durationSec,
  playbackRate,
  drawMode,
  isRecordingVoiceover,
  voiceoverElapsedSec,
  phases = [],
  activeView,
  canRecordVoiceover,
  compact = false,
  onTogglePlay,
  onRewind,
  onStepFrame,
  onSeek,
  onChangeRate,
  onToggleDraw,
  onToggleVoiceover,
  onSwitchView,
}) => {
  const safeDur = Math.max(0.1, durationSec);
  const nextSpeed = () => {
    const idx = SPEEDS.indexOf(playbackRate);
    onChangeRate(SPEEDS[(idx + 1) % SPEEDS.length]);
  };

  return (
    <div
      className={
        compact
          ? 'bg-[#020a18] border-t border-cyan-400/30 px-3 py-2.5 space-y-2 select-none'
          : 'hud-panel rounded-2xl p-3 sm:p-4 space-y-3 select-none'
      }
    >
      {/* Frame Scrub Slider with Phase Markers */}
      <div className="space-y-1.5">
        <div className="relative pt-1">
          <input
            aria-label="Scrub video timeline"
            type="range"
            min={0}
            max={safeDur}
            step={0.02}
            value={Math.min(safeDur, currentTimeSec)}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="diamond-scrub w-full"
          />
          {/* Phase Tick Badges */}
          {phases.length > 0 && (
            <div className="relative h-5 mt-1">
              {phases.map((p) => {
                const leftPct = Math.max(2, Math.min(94, (p.timeSec / safeDur) * 100));
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSeek(p.timeSec)}
                    style={{ left: `${leftPct}%` }}
                    title={`${p.label} (${p.timeSec.toFixed(2)}s)`}
                    className="absolute -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-slate-900/90 border border-slate-700 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 hover:border-cyan-400 transition whitespace-nowrap"
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${TIER_DOT[p.tier]}`} />
                    <span className="hidden sm:inline">{p.label.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
          <span>{currentTimeSec.toFixed(2)}s</span>
          <span className="text-cyan-300 font-semibold">
            {playbackRate === 1 ? 'Real-Time (1x)' : `Slow-Mo (${playbackRate}x)`}
          </span>
          <span>{safeDur.toFixed(2)}s</span>
        </div>
      </div>

      {/* Clear, Large Coach Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onRewind}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 px-3 py-2.5 text-xs sm:text-sm font-semibold text-white transition"
          >
            <RotateCcw className="w-4 h-4 text-cyan-400" />
            <span>Rewind</span>
          </button>

          <button
            type="button"
            onClick={() => onStepFrame(-1)}
            aria-label="Previous frame"
            className="rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 p-2.5 text-slate-200 transition"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold px-4 py-2.5 text-xs sm:text-sm shadow-lg shadow-cyan-500/25 transition"
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={() => onStepFrame(1)}
            aria-label="Next frame"
            className="rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 p-2.5 text-slate-200 transition"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          {/* Slow-Mo Speed Pill */}
          <div className="inline-flex items-center rounded-xl bg-slate-900 border border-slate-700 p-0.5">
            <button
              type="button"
              onClick={nextSpeed}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-bold text-cyan-300 sm:hidden"
            >
              <Gauge className="w-4 h-4" />
              {playbackRate}x
            </button>
            <div className="hidden sm:flex items-center gap-0.5">
              {SPEEDS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onChangeRate(spd)}
                  className={`px-2.5 py-2 rounded-lg text-xs font-bold transition ${
                    playbackRate === spd
                      ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/50'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Side: S-Pen Draw, Voiceover, and Instant Deep Analysis Switch */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onToggleDraw}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold border transition ${
              drawMode
                ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-lg shadow-amber-400/25'
                : 'bg-slate-800/90 hover:bg-slate-700 text-slate-100 border-slate-700'
            }`}
          >
            <PenTool className="w-4 h-4" />
            <span>{drawMode ? 'S-Pen Active' : 'Draw / S-Pen'}</span>
          </button>

          {canRecordVoiceover && (
            <button
              type="button"
              onClick={onToggleVoiceover}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold border transition ${
                isRecordingVoiceover
                  ? 'bg-red-500 text-white border-red-400 animate-pulse'
                  : 'bg-slate-800/90 hover:bg-slate-700 text-slate-100 border-slate-700'
              }`}
            >
              {isRecordingVoiceover ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop ({voiceoverElapsedSec}s)</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4 text-rose-400" />
                  <span>Voiceover</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => onSwitchView(activeView === 'video' ? 'deep-analysis' : 'video')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500/25 to-blue-500/25 hover:from-cyan-500/35 hover:to-blue-500/35 border border-cyan-400/50 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-cyan-200 transition"
          >
            {activeView === 'video' ? (
              <>
                <Activity className="w-4 h-4 text-cyan-300" />
                <span>Deep Analysis</span>
              </>
            ) : (
              <>
                <Video className="w-4 h-4 text-cyan-300" />
                <span>Raw Video</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
