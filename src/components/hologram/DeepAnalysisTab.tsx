import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Eraser,
  Film,
  Grid,
  Hand,
  Mic,
  PenTool,
  PlayCircle,
  Plus,
  RotateCcw,
  Save,
  Square,
  Trash2,
  Video as VideoIcon,
  Volume2,
  ZoomIn,
} from 'lucide-react';
import type {
  BreakdownEvent,
  MarkupStroke,
  MarkupTool,
  VideoClip,
  VoiceoverBreakdown,
} from '../../types/domain';
import {
  startUniversalVoiceRecorder,
  type UniversalVoiceRecorder,
} from '../../media/audioEncoder';
import { BottomControlDock } from '../video/BottomControlDock';
import {
  SPenCanvas,
  STROKE_WIDTHS,
  TELESTRATOR_COLORS,
  TELESTRATOR_TOOLS,
} from '../video/SPenCanvas';
import { findNearestFrameIndex } from './hologramUtils';

interface DeepAnalysisTabProps {
  video: VideoClip | null;
  videos: VideoClip[];
  resolvedVideoUrl?: string;
  currentTimeSec: number;
  isPlaying: boolean;
  playbackRate: number;
  drawMode: boolean;
  isCoach: boolean;
  onSelectVideo: (video: VideoClip) => void;
  onSaveVideo: (video: VideoClip, blob?: Blob) => Promise<void>;
  onDeleteVideo: (videoId: string) => Promise<void>;
  onSaveAudioBlob: (key: string, blob: Blob) => Promise<string>;
  onResolveMediaUrl: (url: string) => Promise<string>;
  onTimeChange: (timeSec: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onPlaybackRateChange: (rate: number) => void;
  onToggleDraw: () => void;
  onSwitchToVideo: () => void;
}

const DEMO_POSE_LINKS: [number, number][] = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
];

export const DeepAnalysisTab: React.FC<DeepAnalysisTabProps> = ({
  video,
  videos,
  resolvedVideoUrl,
  currentTimeSec,
  isPlaying,
  playbackRate,
  drawMode,
  isCoach,
  onSelectVideo,
  onSaveVideo,
  onDeleteVideo,
  onSaveAudioBlob,
  onResolveMediaUrl,
  onTimeChange,
  onPlayingChange,
  onPlaybackRateChange,
  onToggleDraw,
  onSwitchToVideo,
}) => {
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const timeRef = useRef(currentTimeSec);
  timeRef.current = currentTimeSec;

  // Telestrator toolbar state (docked cleanly above video — never blocks the player)
  const [tool, setTool] = useState<MarkupTool>('pen');
  const [color, setColor] = useState<string>('#00E5FF');
  const [strokeWidth, setStrokeWidth] = useState<number>(3.8);
  const [pinMoment, setPinMoment] = useState<boolean>(false);
  const [palmReject, setPalmReject] = useState<boolean>(false);
  const [showGrid, setShowGrid] = useState<boolean>(false);
  const [zoom, setZoom] = useState<1 | 1.5 | 2>(1);

  // Coach voiceover recording & synchronized playback state
  const [isRecordingVoiceover, setIsRecordingVoiceover] = useState(false);
  const [voiceoverElapsedSec, setVoiceoverElapsedSec] = useState(0);
  const voiceRecorderRef = useRef<UniversalVoiceRecorder | null>(null);
  const voiceStartMsRef = useRef<number>(0);
  const breakdownEventsRef = useRef<BreakdownEvent[]>([]);
  const [playingBreakdownId, setPlayingBreakdownId] = useState<string | null>(null);
  const [replayStrokes, setReplayStrokes] = useState<MarkupStroke[] | null>(null);
  const breakdownAudioRef = useRef<HTMLAudioElement | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Coach written breakdown notes
  const [notesDraft, setNotesDraft] = useState<string>(video?.coachNotes ?? '');
  const [notesSavedToast, setNotesSavedToast] = useState(false);
  const [confirmDeleteClipId, setConfirmDeleteClipId] = useState<string | null>(null);

  useEffect(() => {
    setNotesDraft(video?.coachNotes ?? '');
    setNotesSavedToast(false);
    setPlayingBreakdownId(null);
    setReplayStrokes(null);
    breakdownAudioRef.current?.pause();
  }, [video?.id]);

  // Clean up mic and audio playback on unmount
  useEffect(() => {
    return () => {
      voiceRecorderRef.current?.stop().catch(() => undefined);
      breakdownAudioRef.current?.pause();
    };
  }, []);

  const isSampleVideo = Boolean(video?.videoUrl.startsWith('sample://'));
  const durationSec = video?.durationSec ?? 2.0;

  // Sync HTML5 video playback & speed
  useEffect(() => {
    const el = videoElRef.current;
    if (!el || isSampleVideo) return;
    el.playbackRate = playbackRate;
    if (isPlaying) {
      el.play().catch(() => onPlayingChange(false));
    } else {
      el.pause();
    }
  }, [isPlaying, playbackRate, isSampleVideo, resolvedVideoUrl]);

  // Keep real <video> synced when scrubbed externally
  useEffect(() => {
    const el = videoElRef.current;
    if (!el || isSampleVideo) return;
    if (Math.abs(el.currentTime - currentTimeSec) > 0.04) {
      el.currentTime = currentTimeSec;
    }
  }, [currentTimeSec, isSampleVideo]);

  // Drive playback clock for built-in sample clips
  useEffect(() => {
    if (!isSampleVideo || !isPlaying || !video) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = ((now - last) / 1000) * playbackRate;
      last = now;
      const next = timeRef.current + dt;
      const looped = next >= video.durationSec ? 0 : Number(next.toFixed(3));
      timeRef.current = looped;
      onTimeChange(looped);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isSampleVideo, isPlaying, playbackRate, video?.id, video?.durationSec, onTimeChange]);

  // Render clean batting cage/mound demo stage for built-in sample clips
  useEffect(() => {
    if (!isSampleVideo || !video || !sampleCanvasRef.current) return;
    const canvas = sampleCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a1222');
    bg.addColorStop(0.72, '#0f1d33');
    bg.addColorStop(1, '#12261e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148,163,184,0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h * 0.82);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(20, 83, 45, 0.35)';
    ctx.fillRect(0, h * 0.82, w, h * 0.18);

    const frames = video.poseFrames;
    if (frames.length) {
      const frameIdx = findNearestFrameIndex(frames, currentTimeSec);
      const ratio = frames.length > 1 ? frameIdx / (frames.length - 1) : 0;
      const lms = frames[frameIdx].landmarks2D;

      const lFoot = lms[27];
      const rFoot = lms[28];
      if (lFoot && rFoot) {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.ellipse(((lFoot.x + rFoot.x) / 2) * w, h * 0.88, 72, 12, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      for (const [a, b] of DEMO_POSE_LINKS) {
        const pa = lms[a];
        const pb = lms[b];
        if (!pa || !pb) continue;
        ctx.beginPath();
        ctx.moveTo(pa.x * w, pa.y * h);
        ctx.lineTo(pb.x * w, pb.y * h);
        ctx.stroke();
      }
      const nose = lms[0];
      if (nose) {
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(nose.x * w, nose.y * h, 17, 0, Math.PI * 2);
        ctx.fill();
      }
      if (video.mode === 'hitting' && lms[15] && lms[16]) {
        const handX = ((lms[15].x + lms[16].x) / 2) * w;
        const handY = ((lms[15].y + lms[16].y) / 2) * h;
        const angle = -2.1 + ratio * 3.7;
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(handX, handY);
        ctx.lineTo(handX + Math.cos(angle) * 95, handY + Math.sin(angle) * 95);
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(15,23,42,0.78)';
      ctx.fillRect(14, 14, 285, 28);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`DEMO ${video.mode.toUpperCase()} CLIP · IMPORT REAL VIDEO TO MARK UP`, 22, 32);
    }
  }, [isSampleVideo, video, currentTimeSec]);

  // Voiceover recording elapsed timer
  useEffect(() => {
    if (!isRecordingVoiceover) return;
    const interval = setInterval(() => {
      setVoiceoverElapsedSec(Math.round((Date.now() - voiceStartMsRef.current) / 1000));
    }, 500);
    return () => clearInterval(interval);
  }, [isRecordingVoiceover]);

  const recordBreakdownEvent = (ev: Omit<BreakdownEvent, 'elapsedMs'>) => {
    if (!isRecordingVoiceover) return;
    breakdownEventsRef.current.push({
      ...ev,
      elapsedMs: Date.now() - voiceStartMsRef.current,
    });
  };

  if (!video) {
    return (
      <div className="hud-panel rounded-2xl p-10 text-center space-y-3">
        <VideoIcon className="w-10 h-10 mx-auto text-cyan-400" />
        <h3 className="text-lg font-bold text-white">No Video Clip Selected</h3>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          Record a live swing/throw or import a video in the <strong>Video</strong> tab, then come here to draw, measure angles, and record synchronized voiceover breakdowns.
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

  const handleSeek = (t: number) => {
    const clamped = Math.max(0, Math.min(durationSec, t));
    onTimeChange(clamped);
    if (videoElRef.current && !isSampleVideo) {
      videoElRef.current.currentTime = clamped;
    }
    recordBreakdownEvent({ videoTimeSec: clamped, playbackRate, activeTab: 'deep-analysis' });
  };

  const handleAddStroke = async (stroke: MarkupStroke) => {
    recordBreakdownEvent({
      videoTimeSec: currentTimeSec,
      playbackRate,
      activeTab: 'deep-analysis',
      strokeAdded: stroke,
    });
    await onSaveVideo({
      ...video,
      markups: [...video.markups, stroke],
      reviewedByCoach: isCoach ? true : video.reviewedByCoach,
    });
  };

  const handleUndoStroke = async () => {
    if (video.markups.length === 0) return;
    await onSaveVideo({ ...video, markups: video.markups.slice(0, -1) });
  };

  const handleClearStrokes = async () => {
    recordBreakdownEvent({
      videoTimeSec: currentTimeSec,
      playbackRate,
      activeTab: 'deep-analysis',
      strokesCleared: true,
    });
    await onSaveVideo({ ...video, markups: [] });
  };

  const handleToggleVoiceover = async () => {
    if (isRecordingVoiceover) {
      setIsRecordingVoiceover(false);
      const recorder = voiceRecorderRef.current;
      voiceRecorderRef.current = null;
      if (!recorder) return;
      try {
        const wavBlob = await recorder.stop();
        const breakdownId = `vo-${Date.now()}`;
        const audioUrl = await onSaveAudioBlob(breakdownId, wavBlob);
        const breakdown: VoiceoverBreakdown = {
          id: breakdownId,
          title: `Coach Breakdown (${new Date().toLocaleDateString()} · ${new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })})`,
          audioUrl,
          durationMs: Date.now() - voiceStartMsRef.current,
          events: breakdownEventsRef.current,
          createdAt: new Date().toISOString(),
        };
        await onSaveVideo({
          ...video,
          breakdowns: [breakdown, ...video.breakdowns],
          reviewedByCoach: true,
        });
        setStatusMessage('Voiceover breakdown saved (universal WAV — plays on iPhone, Android & desktop).');
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message : 'Unable to save voiceover.');
      }
      return;
    }

    try {
      // Automatically turn on drawing so coach can narrate and draw seamlessly
      if (!drawMode) onToggleDraw();
      breakdownEventsRef.current = [
        { elapsedMs: 0, videoTimeSec: currentTimeSec, playbackRate, activeTab: 'deep-analysis' },
      ];
      voiceStartMsRef.current = Date.now();
      setVoiceoverElapsedSec(0);
      voiceRecorderRef.current = await startUniversalVoiceRecorder();
      setIsRecordingVoiceover(true);
      setStatusMessage('Recording live voiceover + video scrubbing + S-Pen drawings...');
    } catch {
      setStatusMessage('Microphone permission is needed to record a coach voiceover breakdown.');
    }
  };

  const handleStopBreakdownReplay = () => {
    breakdownAudioRef.current?.pause();
    setPlayingBreakdownId(null);
    setReplayStrokes(null);
  };

  const handlePlayBreakdown = async (bd: VoiceoverBreakdown) => {
    if (playingBreakdownId === bd.id) {
      handleStopBreakdownReplay();
      return;
    }
    const resolvedAudio = await onResolveMediaUrl(bd.audioUrl);
    if (!resolvedAudio) {
      setStatusMessage('Audio clip unavailable on this device.');
      return;
    }
    breakdownAudioRef.current?.pause();
    const audio = new Audio(resolvedAudio);
    breakdownAudioRef.current = audio;
    setPlayingBreakdownId(bd.id);
    setReplayStrokes([]);
    onPlayingChange(false);

    let evIdx = 0;
    const sorted = [...bd.events].sort((a, b) => a.elapsedMs - b.elapsedMs);

    const syncLoop = () => {
      if (audio.paused || audio.ended) {
        setPlayingBreakdownId(null);
        setReplayStrokes(null);
        return;
      }
      const elapsed = audio.currentTime * 1000;
      while (evIdx < sorted.length && sorted[evIdx].elapsedMs <= elapsed) {
        const ev = sorted[evIdx];
        onTimeChange(ev.videoTimeSec);
        if (videoElRef.current && !isSampleVideo) {
          videoElRef.current.currentTime = ev.videoTimeSec;
        }
        onPlaybackRateChange(ev.playbackRate);
        if (ev.strokesCleared) {
          setReplayStrokes([]);
        } else if (ev.strokeAdded) {
          const added = ev.strokeAdded;
          setReplayStrokes((prev) => [...(prev ?? []), added]);
        }
        evIdx++;
      }
      requestAnimationFrame(syncLoop);
    };

    audio.onended = () => {
      setPlayingBreakdownId(null);
      setReplayStrokes(null);
    };
    try {
      await audio.play();
      requestAnimationFrame(syncLoop);
    } catch {
      setPlayingBreakdownId(null);
      setReplayStrokes(null);
      setStatusMessage('Tap Play Breakdown again to allow audio playback in your browser.');
    }
  };

  const handleDeleteBreakdown = async (bdId: string) => {
    if (playingBreakdownId === bdId) handleStopBreakdownReplay();
    await onSaveVideo({
      ...video,
      breakdowns: video.breakdowns.filter((b) => b.id !== bdId),
    });
  };

  const handleSaveNotes = async () => {
    await onSaveVideo({
      ...video,
      coachNotes: notesDraft,
      reviewedByCoach: true,
    });
    setNotesSavedToast(true);
    setTimeout(() => setNotesSavedToast(false), 2000);
  };

  const handleInsertTimestamp = () => {
    const stamp = `[${currentTimeSec.toFixed(2)}s] `;
    setNotesDraft((prev) => (prev ? `${prev}\n${stamp}` : stamp));
  };

  const handleDeleteCurrentClip = async (clipId: string, title: string) => {
    if (confirmDeleteClipId !== clipId) {
      setConfirmDeleteClipId(clipId);
      return;
    }
    setConfirmDeleteClipId(null);
    await onDeleteVideo(clipId);
    setStatusMessage(`Deleted "${title}". All other clips stay saved in the library.`);
  };

  const nextZoom = () => {
    setZoom((z) => (z === 1 ? 1.5 : z === 1.5 ? 2 : 1));
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* Main Coach Telestrator & Video Stage */}
      <div className="xl:col-span-8 space-y-3">
        {/* Studio Header */}
        <div className="hud-panel rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center">
              <PenTool className="w-4 h-4 text-cyan-300" />
            </div>
            <div>
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <span>Coach Film Breakdown & Telestrator</span>
                <span className="rounded-md bg-slate-800 border border-slate-700 px-2 py-0.5 text-[10px] font-mono uppercase text-cyan-300">
                  {video.mode} · {video.handedness}H
                </span>
              </div>
              <div className="text-[11px] text-slate-400 truncate max-w-md">{video.title}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              title="Toggle vertical & horizontal alignment reference grid"
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold border transition ${
                showGrid
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Grid</span>
            </button>
            <button
              type="button"
              onClick={nextZoom}
              title="Cycle video zoom (1x / 1.5x / 2x)"
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold border transition ${
                zoom > 1
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              <ZoomIn className="w-3.5 h-3.5" />
              <span>{zoom}x</span>
            </button>
            {isCoach && (
              <button
                type="button"
                onClick={handleToggleVoiceover}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold border transition ${
                  isRecordingVoiceover
                    ? 'bg-red-500 text-white border-red-400 animate-pulse'
                    : 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border-rose-400/40'
                }`}
              >
                {isRecordingVoiceover ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop Rec ({voiceoverElapsedSec}s)</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    <span>Record Voiceover</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {statusMessage && (
          <div className="rounded-xl bg-cyan-500/15 border border-cyan-400/35 px-4 py-2 text-xs text-cyan-100">
            {statusMessage}
          </div>
        )}

        {/* Unified Film Room Frame: Docked Drawing Bar (top) + Clean Video Canvas + Playback Dock (directly underneath) */}
        <div className="rounded-2xl overflow-hidden bg-black border border-cyan-500/30 shadow-2xl">
          {/* Docked Telestrator Toolbar — ALWAYS accessible right above the video without blocking the hitter/pitcher */}
          <div className="bg-[#050c1b] border-b border-cyan-500/25 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {TELESTRATOR_TOOLS.map(({ id, icon: Icon, label }) => {
                const isSelected = drawMode && tool === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setTool(id);
                      if (!drawMode) onToggleDraw();
                    }}
                    title={label}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                      isSelected
                        ? 'bg-cyan-400 text-slate-950 shadow-sm'
                        : 'bg-slate-900/90 text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Coaching Ink Colors */}
              <div className="flex items-center gap-1">
                {TELESTRATOR_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.label}
                    aria-label={`Ink color ${c.label}`}
                    onClick={() => {
                      setColor(c.hex);
                      if (!drawMode) onToggleDraw();
                    }}
                    style={{ backgroundColor: c.hex }}
                    className={`w-5 h-5 rounded-full border-2 transition ${
                      color === c.hex ? 'border-white scale-110 ring-2 ring-cyan-400/50' : 'border-slate-800'
                    }`}
                  />
                ))}
              </div>

              <div className="w-px h-5 bg-slate-800" />

              {/* Stroke Thickness */}
              <div className="flex items-center gap-0.5 rounded-lg bg-slate-900 p-0.5">
                {STROKE_WIDTHS.map((sw) => (
                  <button
                    key={sw.label}
                    type="button"
                    onClick={() => setStrokeWidth(sw.value)}
                    className={`px-2 py-1 rounded text-[10px] font-bold transition ${
                      strokeWidth === sw.value
                        ? 'bg-cyan-500/30 text-cyan-100'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {sw.label}
                  </button>
                ))}
              </div>

              {/* Pin Moment vs Full Clip */}
              <button
                type="button"
                onClick={() => setPinMoment((v) => !v)}
                title="Toggle whether drawings stay across the full clip or only appear around this timestamp (±0.55s)"
                className={`px-2 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition ${
                  pinMoment
                    ? 'bg-amber-400/25 text-amber-200 border border-amber-400/50'
                    : 'bg-slate-900 text-slate-300 border border-slate-800'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{pinMoment ? 'This Moment' : 'Full Clip'}</span>
              </button>

              {/* S-Pen Palm Rejection */}
              <button
                type="button"
                onClick={() => setPalmReject((v) => !v)}
                title="S-Pen Palm Rejection Lock (ignores finger/palm touches)"
                className={`px-2 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition ${
                  palmReject
                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                    : 'bg-slate-900 text-slate-300 border border-slate-800'
                }`}
              >
                <Hand className="w-3.5 h-3.5" />
                <span>{palmReject ? 'S-Pen Only' : 'Touch+Pen'}</span>
              </button>

              {/* Undo & Clear */}
              <button
                type="button"
                onClick={handleUndoStroke}
                disabled={video.markups.length === 0}
                title="Undo last drawing"
                className="p-1.5 rounded-lg bg-slate-900 text-slate-200 hover:bg-slate-800 disabled:opacity-40"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleClearStrokes}
                disabled={video.markups.length === 0}
                title="Clear all drawings"
                className="p-1.5 rounded-lg bg-slate-900 text-rose-400 hover:bg-slate-800 disabled:opacity-40"
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Crisp Real Video + Optional Alignment Grid + Live S-Pen Drawing Canvas */}
          <div className="relative h-[360px] sm:h-[430px] lg:h-[460px] flex items-center justify-center bg-black overflow-hidden">
            <div
              className="relative w-full h-full flex items-center justify-center transition-transform duration-150"
              style={{ transform: `scale(${zoom})` }}
            >
              {isSampleVideo ? (
                <canvas
                  ref={sampleCanvasRef}
                  width={960}
                  height={540}
                  className="w-full h-full object-contain"
                />
              ) : (
                <video
                  ref={videoElRef}
                  src={resolvedVideoUrl}
                  crossOrigin="anonymous"
                  playsInline
                  muted
                  onTimeUpdate={(e) => onTimeChange(Number(e.currentTarget.currentTime.toFixed(3)))}
                  onEnded={() => onPlayingChange(false)}
                  className="w-full h-full object-contain"
                />
              )}

              {/* Optional Plumb-Line & Horizon Alignment Reference Grid */}
              {showGrid && (
                <div className="pointer-events-none absolute inset-0 z-10">
                  <div className="w-full h-full grid grid-cols-6 grid-rows-4">
                    {Array.from({ length: 24 }).map((_, i) => (
                      <div key={i} className="border border-cyan-300/15" />
                    ))}
                  </div>
                  <div className="absolute inset-y-0 left-1/2 w-px bg-cyan-400/45" />
                  <div className="absolute inset-x-0 top-1/2 h-px bg-cyan-400/45" />
                </div>
              )}

              <SPenCanvas
                active={drawMode}
                toolbarMode="none"
                controlledTool={tool}
                controlledColor={color}
                controlledStrokeWidth={strokeWidth}
                controlledPinMoment={pinMoment}
                controlledPalmReject={palmReject}
                onToolChange={setTool}
                onColorChange={setColor}
                onStrokeWidthChange={setStrokeWidth}
                onPinMomentChange={setPinMoment}
                onPalmRejectChange={setPalmReject}
                strokes={replayStrokes ?? video.markups}
                currentTimeSec={currentTimeSec}
                durationSec={durationSec}
                onAddStroke={handleAddStroke}
                onUndo={handleUndoStroke}
                onClear={handleClearStrokes}
              />
            </div>

            {isRecordingVoiceover && (
              <div className="pointer-events-none absolute top-3 left-3 z-30 inline-flex items-center gap-2 rounded-full bg-red-600/95 px-3 py-1 text-xs font-extrabold text-white shadow-lg animate-pulse">
                <span className="w-2 h-2 rounded-full bg-white" />
                REC VOICEOVER · {voiceoverElapsedSec}s
              </div>
            )}

            {playingBreakdownId && (
              <div className="absolute top-3 left-3 z-30 inline-flex items-center gap-2 rounded-full bg-emerald-500/95 px-3 py-1 text-xs font-extrabold text-slate-950 shadow-lg">
                <Volume2 className="w-3.5 h-3.5" />
                <span>Playing Synced Coach Breakdown</span>
                <button
                  type="button"
                  onClick={handleStopBreakdownReplay}
                  className="ml-1 underline font-black"
                >
                  Stop
                </button>
              </div>
            )}

            {drawMode && tool === 'angle' && (
              <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-30 rounded-full bg-slate-950/90 border border-cyan-400/40 px-3 py-1 text-[11px] font-semibold text-cyan-200">
                Angle Tool: Tap 3 points (Point 1 → Vertex → Point 3) to measure degrees
              </div>
            )}
          </div>

          {/* Play, Rewind, Frame Step, Slow-Mo, Slider, S-Pen & Voiceover Dock Glued Directly Under Video */}
          <BottomControlDock
            compact
            isPlaying={isPlaying}
            currentTimeSec={currentTimeSec}
            durationSec={durationSec}
            playbackRate={playbackRate}
            drawMode={drawMode}
            isRecordingVoiceover={isRecordingVoiceover}
            voiceoverElapsedSec={voiceoverElapsedSec}
            phases={video.report?.phases ?? []}
            activeView="deep-analysis"
            canRecordVoiceover={isCoach}
            onTogglePlay={() => onPlayingChange(!isPlaying)}
            onRewind={() => handleSeek(Math.max(0, currentTimeSec - 0.5))}
            onStepFrame={(dir) => handleSeek(currentTimeSec + dir * 0.04)}
            onSeek={handleSeek}
            onChangeRate={(rate) => {
              onPlaybackRateChange(rate);
              recordBreakdownEvent({ videoTimeSec: currentTimeSec, playbackRate: rate, activeTab: 'deep-analysis' });
            }}
            onToggleDraw={onToggleDraw}
            onToggleVoiceover={handleToggleVoiceover}
            onSwitchView={(target) => {
              if (target === 'video') onSwitchToVideo();
            }}
          />
        </div>
      </div>

      {/* Right Studio Column: Voiceover Breakdowns, Coach Notes, and Clip Switcher */}
      <div className="xl:col-span-4 space-y-4">
        {/* Saved Coach Voiceover Breakdowns */}
        <div className="hud-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-cyan-400" />
              Voiceover Breakdowns ({video.breakdowns.length})
            </h3>
            {isCoach && (
              <button
                type="button"
                onClick={handleToggleVoiceover}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  isRecordingVoiceover
                    ? 'bg-red-500 text-white animate-pulse'
                    : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                }`}
              >
                <Mic className="w-3 h-3" />
                {isRecordingVoiceover ? `Stop (${voiceoverElapsedSec}s)` : 'New Voiceover'}
              </button>
            )}
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Hit <strong>New Voiceover</strong>, talk while scrubbing slow-mo and drawing with your S-Pen — students play it back and watch every stroke sync live with your voice.
          </p>

          {video.breakdowns.length === 0 ? (
            <div className="rounded-xl bg-slate-950/60 border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
              No voiceover breakdowns recorded on this clip yet.
            </div>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {video.breakdowns.map((bd) => {
                const isThisPlaying = playingBreakdownId === bd.id;
                return (
                  <div
                    key={bd.id}
                    className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition ${
                      isThisPlaying
                        ? 'bg-emerald-500/15 border-emerald-400/50'
                        : 'bg-slate-900/70 border-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handlePlayBreakdown(bd)}
                      className="flex items-center gap-2 text-left flex-1 min-w-0"
                    >
                      <PlayCircle
                        className={`w-5 h-5 shrink-0 ${
                          isThisPlaying ? 'text-emerald-300' : 'text-cyan-400'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{bd.title}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {Math.max(1, Math.round(bd.durationMs / 1000))}s · {bd.events.length} synced cues
                        </div>
                      </div>
                    </button>
                    {isCoach && (
                      <button
                        type="button"
                        onClick={() => handleDeleteBreakdown(bd.id)}
                        title="Delete voiceover"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Coach Written Breakdown Notes & Timestamps */}
        <div className="hud-panel rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">Coach Breakdown Notes</h3>
            {isCoach && (
              <button
                type="button"
                onClick={handleInsertTimestamp}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2 py-1 text-[11px] font-mono font-bold text-cyan-300"
              >
                <Plus className="w-3 h-3" />
                Stamp {currentTimeSec.toFixed(2)}s
              </button>
            )}
          </div>

          {isCoach ? (
            <>
              <textarea
                rows={4}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Write coaching cues, drill focus, and timestamp notes for this athlete..."
                className="w-full rounded-xl bg-slate-950/90 border border-slate-700 focus:border-cyan-400 focus:outline-none p-2.5 text-xs text-slate-100 leading-relaxed"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">
                  {video.markups.length} drawing{video.markups.length === 1 ? '' : 's'} saved on clip
                </span>
                <button
                  type="button"
                  onClick={handleSaveNotes}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold px-3.5 py-1.5 text-xs transition"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{notesSavedToast ? 'Saved!' : 'Save Notes'}</span>
                </button>
              </div>
            </>
          ) : (
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 text-xs text-slate-200 whitespace-pre-wrap leading-relaxed min-h-[76px]">
              {video.coachNotes?.trim() || 'No written coach notes on this clip yet.'}
            </div>
          )}
        </div>

        {/* Quick Clip Switcher */}
        <div className="hud-panel rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Film className="w-4 h-4 text-cyan-400" />
              Student Clips ({videos.length})
            </h3>
            <button
              type="button"
              onClick={onSwitchToVideo}
              className="text-[11px] font-bold text-cyan-300 hover:text-cyan-200"
            >
              + Record / Import
            </button>
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {videos.map((v) => {
              const selected = v.id === video.id;
              const isConfirming = confirmDeleteClipId === v.id;
              return (
                <div
                  key={v.id}
                  className={`rounded-xl p-2 border transition flex items-center justify-between gap-2 ${
                    selected
                      ? 'bg-cyan-500/15 border-cyan-400/60'
                      : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectVideo(v)}
                    className="flex-1 text-left min-w-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white truncate">{v.title}</span>
                      <span className="text-[10px] font-mono uppercase text-cyan-300 shrink-0">
                        {v.mode}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-400">
                      <span>
                        {v.markups.length} drawings · {v.breakdowns.length} voiceovers
                      </span>
                      <span>{v.durationSec.toFixed(1)}s</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCurrentClip(v.id, v.title)}
                    aria-label={`Delete ${v.title}`}
                    className={`shrink-0 rounded-lg px-1.5 py-1 text-[10px] font-bold transition ${
                      isConfirming
                        ? 'bg-rose-600 text-white'
                        : 'text-slate-500 hover:text-rose-400 hover:bg-slate-800'
                    }`}
                  >
                    {isConfirming ? 'Delete?' : <Trash2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
