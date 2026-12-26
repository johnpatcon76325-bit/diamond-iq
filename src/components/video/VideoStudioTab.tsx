import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Film,
  PenTool,
  PlayCircle,
  Scissors,
  Trash2,
  Upload,
  Video as VideoIcon,
  Volume2,
} from 'lucide-react';
import type {
  BreakdownEvent,
  CameraAngle,
  Handedness,
  MarkupStroke,
  MechanicMode,
  StudentProfile,
  VideoClip,
  VoiceoverBreakdown,
} from '../../types/domain';
import {
  clampTrimWindow,
  selectBestVideoMimeType,
  startUniversalVoiceRecorder,
  type UniversalVoiceRecorder,
} from '../../media/audioEncoder';
import { BottomControlDock } from './BottomControlDock';
import { SPenCanvas } from './SPenCanvas';
import { findNearestFrameIndex } from '../hologram/hologramUtils';

interface VideoStudioTabProps {
  student: StudentProfile;
  videos: VideoClip[];
  activeVideo: VideoClip | null;
  isCoach: boolean;
  resolvedVideoUrl: string;
  currentTimeSec: number;
  isPlaying: boolean;
  playbackRate: number;
  drawMode: boolean;
  onSelectVideo: (video: VideoClip) => void;
  onSaveVideo: (video: VideoClip, blob?: Blob) => Promise<void>;
  onDeleteVideo: (videoId: string) => Promise<void>;
  onSaveAudioBlob: (key: string, blob: Blob) => Promise<string>;
  onResolveMediaUrl: (url: string) => Promise<string>;
  onTimeChange: (timeSec: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onPlaybackRateChange: (rate: number) => void;
  onToggleDraw: () => void;
  onSwitchToDeepAnalysis: () => void;
  onAnalysisCompleted: (video: VideoClip) => Promise<void>;
}

const MODE_LABELS: Record<MechanicMode, string> = {
  hitting: 'Hitting',
  pitching: 'Pitching',
  catching: 'Catching',
};

const POSE_LINKS: [number, number][] = [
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

export const VideoStudioTab: React.FC<VideoStudioTabProps> = ({
  student,
  videos,
  activeVideo,
  isCoach,
  resolvedVideoUrl,
  currentTimeSec,
  isPlaying,
  playbackRate,
  drawMode,
  onSelectVideo,
  onSaveVideo,
  onDeleteVideo,
  onSaveAudioBlob,
  onResolveMediaUrl,
  onTimeChange,
  onPlayingChange,
  onPlaybackRateChange,
  onToggleDraw,
  onSwitchToDeepAnalysis,
}) => {
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const livePreviewRef = useRef<HTMLVideoElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const liveStreamRef = useRef<MediaStream | null>(null);

  const [modeFilter, setModeFilter] = useState<'all' | MechanicMode>('all');
  const [captureMode, setCaptureMode] = useState<MechanicMode>(
    student.position.toUpperCase().includes('C')
      ? 'catching'
      : student.position.toUpperCase().includes('P')
        ? 'pitching'
        : 'hitting'
  );
  const [cameraAngle, setCameraAngle] = useState<CameraAngle>('side');
  const [handedness, setHandedness] = useState<Handedness>(student.bats);
  const [isLiveCameraOpen, setIsLiveCameraOpen] = useState(false);
  const [isRecordingLive, setIsRecordingLive] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Voiceover Breakdown state
  const [isRecordingVoiceover, setIsRecordingVoiceover] = useState(false);
  const [voiceoverElapsedSec, setVoiceoverElapsedSec] = useState(0);
  const voiceRecorderRef = useRef<UniversalVoiceRecorder | null>(null);
  const voiceStartMsRef = useRef<number>(0);
  const breakdownEventsRef = useRef<BreakdownEvent[]>([]);
  const [playingBreakdownId, setPlayingBreakdownId] = useState<string | null>(null);
  const [replayStrokes, setReplayStrokes] = useState<MarkupStroke[] | null>(null);
  const breakdownAudioRef = useRef<HTMLAudioElement | null>(null);
  const currentTimeRef = useRef(currentTimeSec);
  currentTimeRef.current = currentTimeSec;

  // Clean up live camera, voiceover mic, and audio playback on unmount
  useEffect(() => {
    return () => {
      liveStreamRef.current?.getTracks().forEach((t) => t.stop());
      voiceRecorderRef.current?.stop().catch(() => undefined);
      breakdownAudioRef.current?.pause();
    };
  }, []);

  const isSampleVideo = Boolean(activeVideo?.videoUrl.startsWith('sample://'));
  const durationSec = activeVideo?.durationSec ?? 1.8;

  // Sync HTML5 video element with controlled playback state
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

  // Animate synthetic sample clip playback when playing (ref-backed so RAF doesn't restart per frame)
  useEffect(() => {
    if (!isSampleVideo || !isPlaying || !activeVideo) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = ((now - last) / 1000) * playbackRate;
      last = now;
      const next = currentTimeRef.current + dt;
      const looped = next >= activeVideo.durationSec ? 0 : Number(next.toFixed(3));
      currentTimeRef.current = looped;
      onTimeChange(looped);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isSampleVideo, isPlaying, playbackRate, activeVideo?.id, activeVideo?.durationSec, onTimeChange]);

  // Render realistic cage/mound demo stage for built-in sample clips
  useEffect(() => {
    if (!isSampleVideo || !activeVideo || !sampleCanvasRef.current) return;
    const canvas = sampleCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Dark athletic facility backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a1222');
    bg.addColorStop(0.72, '#0f1d33');
    bg.addColorStop(1, '#12261e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle cage netting lines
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

    // Pick pose frame nearest currentTimeSec by real timestamp
    const frames = activeVideo.poseFrames;
    if (frames.length) {
      const frameIdx = findNearestFrameIndex(frames, currentTimeSec);
      const ratio = frames.length > 1 ? frameIdx / (frames.length - 1) : 0;
      const frame = frames[frameIdx];
      const lms = frame.landmarks2D;

      // Ground shadow
      const lFoot = lms[27];
      const rFoot = lms[28];
      if (lFoot && rFoot) {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.ellipse(((lFoot.x + rFoot.x) / 2) * w, h * 0.88, 72, 12, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw crisp athletic athlete body silhouette
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      for (const [a, b] of POSE_LINKS) {
        const pa = lms[a];
        const pb = lms[b];
        if (!pa || !pb) continue;
        ctx.beginPath();
        ctx.moveTo(pa.x * w, pa.y * h);
        ctx.lineTo(pb.x * w, pb.y * h);
        ctx.stroke();
      }
      // Head
      const nose = lms[0];
      if (nose) {
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(nose.x * w, nose.y * h, 17, 0, Math.PI * 2);
        ctx.fill();
      }
      // Bat for hitting mode
      if (activeVideo.mode === 'hitting' && lms[15] && lms[16]) {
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

      ctx.fillStyle = 'rgba(15,23,42,0.75)';
      ctx.fillRect(14, 14, 240, 28);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`DEMO ${activeVideo.mode.toUpperCase()} CLIP · DRAW WITH S-PEN`, 24, 32);
    }
  }, [isSampleVideo, activeVideo, currentTimeSec]);

  // Voiceover recording timer + timeline event logging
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

  const handleSeek = (t: number) => {
    const clamped = Math.max(0, Math.min(durationSec, t));
    onTimeChange(clamped);
    if (videoElRef.current && !isSampleVideo) {
      videoElRef.current.currentTime = clamped;
    }
    recordBreakdownEvent({ videoTimeSec: clamped, playbackRate, activeTab: 'video' });
  };

  const handleAddStroke = async (stroke: MarkupStroke) => {
    if (!activeVideo) return;
    recordBreakdownEvent({
      videoTimeSec: currentTimeSec,
      playbackRate,
      activeTab: 'video',
      strokeAdded: stroke,
    });
    const updated: VideoClip = {
      ...activeVideo,
      markups: [...activeVideo.markups, stroke],
    };
    await onSaveVideo(updated);
  };

  const handleUndoStroke = async () => {
    if (!activeVideo || activeVideo.markups.length === 0) return;
    await onSaveVideo({ ...activeVideo, markups: activeVideo.markups.slice(0, -1) });
  };

  const handleClearStrokes = async () => {
    if (!activeVideo) return;
    recordBreakdownEvent({
      videoTimeSec: currentTimeSec,
      playbackRate,
      activeTab: 'video',
      strokesCleared: true,
    });
    await onSaveVideo({ ...activeVideo, markups: [] });
  };

  const handleToggleVoiceover = async () => {
    if (!activeVideo) return;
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
          title: `Coach Breakdown (${new Date().toLocaleDateString()})`,
          audioUrl,
          durationMs: Date.now() - voiceStartMsRef.current,
          events: breakdownEventsRef.current,
          createdAt: new Date().toISOString(),
        };
        await onSaveVideo({
          ...activeVideo,
          breakdowns: [breakdown, ...activeVideo.breakdowns],
          reviewedByCoach: true,
        });
        setStatusMessage('Voiceover breakdown saved in universal WAV format (iPhone & Android ready).');
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message : 'Unable to save voiceover.');
      }
      return;
    }

    try {
      breakdownEventsRef.current = [
        { elapsedMs: 0, videoTimeSec: currentTimeSec, playbackRate, activeTab: 'video' },
      ];
      voiceStartMsRef.current = Date.now();
      setVoiceoverElapsedSec(0);
      voiceRecorderRef.current = await startUniversalVoiceRecorder();
      setIsRecordingVoiceover(true);
      setStatusMessage('Recording coach voice + live scrubbing + S-Pen drawing...');
    } catch {
      setStatusMessage('Microphone access is needed to record a coach voiceover breakdown.');
    }
  };

  const handlePlayBreakdown = async (bd: VoiceoverBreakdown) => {
    const resolvedAudio = await onResolveMediaUrl(bd.audioUrl);
    if (!resolvedAudio) return;
    if (breakdownAudioRef.current) {
      breakdownAudioRef.current.pause();
    }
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
        if (ev.activeTab === 'deep-analysis') {
          onSwitchToDeepAnalysis();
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

  const openLiveCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, frameRate: { ideal: 60 } },
        audio: false,
      });
      liveStreamRef.current = stream;
      setIsLiveCameraOpen(true);
      setTimeout(() => {
        if (livePreviewRef.current) {
          livePreviewRef.current.srcObject = stream;
          livePreviewRef.current.play().catch(() => undefined);
        }
      }, 60);
    } catch {
      setStatusMessage('Camera permission denied or unavailable. Use "Import Video" to load a clip.');
    }
  };

  const closeLiveCamera = () => {
    liveStreamRef.current?.getTracks().forEach((t) => t.stop());
    liveStreamRef.current = null;
    setIsLiveCameraOpen(false);
    setIsRecordingLive(false);
  };

  const toggleLiveRecording = () => {
    if (!liveStreamRef.current) return;
    if (isRecordingLive && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecordingLive(false);
      return;
    }

    const mimeType = selectBestVideoMimeType();
    const chunks: BlobPart[] = [];
    let rec: MediaRecorder;
    try {
      rec =
        typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mimeType)
          ? new MediaRecorder(liveStreamRef.current, { mimeType })
          : new MediaRecorder(liveStreamRef.current);
    } catch {
      setStatusMessage('Browser MediaRecorder unavailable on this device. Use "Import / 240fps" instead.');
      return;
    }
    mediaRecorderRef.current = rec;
    const startTs = Date.now();

    rec.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    rec.onstop = async () => {
      const blob = new Blob(chunks, { type: mimeType });
      const dur = Math.max(1, Number(((Date.now() - startTs) / 1000).toFixed(2)));
      const trimmed = clampTrimWindow(0, dur, dur, 10);
      const clip: VideoClip = {
        id: `vid-${Date.now()}`,
        studentId: student.id,
        mode: captureMode,
        title: `Live ${MODE_LABELS[captureMode]} — ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        source: isCoach ? 'live_coach' : 'student_upload',
        handedness,
        cameraAngle,
        videoUrl: '',
        durationSec: dur,
        trimStartSec: trimmed.trimStartSec,
        trimEndSec: trimmed.trimEndSec,
        syncFrameSec: Number(((trimmed.trimStartSec + trimmed.trimEndSec) / 2).toFixed(2)),
        poseFrames: [],
        markups: [],
        breakdowns: [],
        coachNotes: '',
        createdAt: new Date().toISOString(),
        reviewedByCoach: isCoach,
      };
      await onSaveVideo(clip, blob);
      closeLiveCamera();
      setStatusMessage('Live clip saved! Open Deep Analysis to draw markups and record a voiceover breakdown.');
    };

    rec.start();
    setIsRecordingLive(true);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const tempUrl = URL.createObjectURL(file);
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.src = tempUrl;

    const durResult = await new Promise<{ dur: number; failed: boolean }>((resolve) => {
      const timer = setTimeout(() => resolve({ dur: 4, failed: true }), 4000);
      probe.onloadedmetadata = () => {
        clearTimeout(timer);
        resolve({ dur: Number.isFinite(probe.duration) ? probe.duration : 4, failed: false });
      };
      probe.onerror = () => {
        clearTimeout(timer);
        resolve({ dur: 4, failed: true });
      };
    });
    URL.revokeObjectURL(tempUrl);
    const dur = durResult.dur;

    const trimmed = clampTrimWindow(0, dur, dur, 10);
    const clip: VideoClip = {
      id: `vid-${Date.now()}`,
      studentId: student.id,
      mode: captureMode,
      title: file.name.replace(/\.[^.]+$/, ''),
      source: isCoach ? 'live_coach' : 'student_upload',
      handedness,
      cameraAngle,
      videoUrl: '',
      durationSec: Number(dur.toFixed(2)),
      trimStartSec: trimmed.trimStartSec,
      trimEndSec: trimmed.trimEndSec,
      syncFrameSec: Number(((trimmed.trimStartSec + trimmed.trimEndSec) / 2).toFixed(2)),
      poseFrames: [],
      markups: [],
      breakdowns: [],
      coachNotes: '',
      createdAt: new Date().toISOString(),
      reviewedByCoach: isCoach,
    };
    await onSaveVideo(clip, file);
    setStatusMessage(
      durResult.failed
        ? `Imported "${file.name}", but this browser could not decode its codec (common with iPhone HEVC .mov on Chrome). On iPhone, set Camera → Formats → "Most Compatible" (H.264) for seamless cross-device playback.`
        : `Imported "${file.name}" (${dur.toFixed(1)}s). Open Deep Analysis to draw and record your voiceover breakdown.`
    );
    e.target.value = '';
  };

  const handleDeleteClip = async (clip: VideoClip) => {
    if (confirmDeleteId !== clip.id) {
      setConfirmDeleteId(clip.id);
      return;
    }
    setConfirmDeleteId(null);
    await onDeleteVideo(clip.id);
    setStatusMessage(`Deleted "${clip.title}". All other clips remain saved in ${student.name}'s library.`);
  };

  const filteredVideos = videos.filter((v) => modeFilter === 'all' || v.mode === modeFilter);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Main Video Stage + S-Pen Canvas + Bottom Dock */}
      <div className="lg:col-span-9 space-y-3">
        {/* Top Action Strip */}
        <div className="hud-panel rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Mechanic mode"
              value={captureMode}
              onChange={(e) => setCaptureMode(e.target.value as MechanicMode)}
              className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-bold text-cyan-200"
            >
              <option value="hitting">Hitting</option>
              <option value="pitching">Pitching</option>
              <option value="catching">Catching</option>
            </select>
            <select
              aria-label="Camera angle"
              value={cameraAngle}
              onChange={(e) => setCameraAngle(e.target.value as CameraAngle)}
              className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-slate-200"
            >
              <option value="side">Side View (Recommended)</option>
              <option value="front">Front View</option>
              <option value="behind">Behind View</option>
            </select>
            <select
              aria-label="Handedness"
              value={handedness}
              onChange={(e) => setHandedness(e.target.value as Handedness)}
              className="rounded-xl bg-slate-900 border border-slate-700 px-2.5 py-2 text-xs text-slate-200"
            >
              <option value="R">Right (R)</option>
              <option value="L">Left (L)</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={isLiveCameraOpen ? closeLiveCamera : openLiveCamera}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold px-3.5 py-2 text-xs transition"
            >
              <Camera className="w-4 h-4" />
              <span>{isLiveCameraOpen ? 'Close Camera' : 'Record Live'}</span>
            </button>
            <label className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold px-3.5 py-2 text-xs cursor-pointer transition">
              <Upload className="w-4 h-4 text-cyan-400" />
              <span>Import / 240fps</span>
              <input type="file" accept="video/*" onChange={handleImportFile} className="hidden" />
            </label>
            {activeVideo && (
              <>
                <button
                  type="button"
                  onClick={onSwitchToDeepAnalysis}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500/25 to-cyan-500/25 border border-cyan-400/50 text-cyan-100 font-bold px-3.5 py-2 text-xs hover:from-emerald-500/35 hover:to-cyan-500/35 transition"
                >
                  <PenTool className="w-4 h-4 text-cyan-300" />
                  <span>Draw & Voiceover Breakdown</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteClip(activeVideo)}
                  onMouseLeave={() => {
                    if (confirmDeleteId === activeVideo.id) setConfirmDeleteId(null);
                  }}
                  title="Delete currently selected video (other saved videos stay in account)"
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    confirmDeleteId === activeVideo.id
                      ? 'bg-rose-600 border-rose-400 text-white'
                      : 'bg-slate-900 hover:bg-rose-500/20 border-slate-700 hover:border-rose-400/50 text-rose-300'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{confirmDeleteId === activeVideo.id ? 'Confirm Delete?' : 'Delete Video'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {statusMessage && (
          <div className="rounded-xl bg-cyan-500/15 border border-cyan-400/35 px-4 py-2 text-xs text-cyan-100">
            {statusMessage}
          </div>
        )}

        {/* Live Camera Overlay OR Active Video + Controls Glued Directly Underneath (No Scrolling!) */}
        <div className="rounded-2xl overflow-hidden bg-black border border-cyan-500/25 shadow-xl">
          <div className="relative h-[340px] sm:h-[420px] lg:h-[450px] flex items-center justify-center bg-black">
          {isLiveCameraOpen ? (
            <>
              <video ref={livePreviewRef} muted playsInline className="w-full h-full object-cover" />
              {/* Open-Side Framing Guide */}
              <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-cyan-400/45 rounded-xl flex items-end justify-center pb-3">
                <span className="rounded-full bg-slate-950/80 px-3 py-1 text-[11px] text-cyan-200">
                  Keep full body head-to-cleats inside frame ({cameraAngle.toUpperCase()} VIEW)
                </span>
              </div>
              <button
                type="button"
                onClick={toggleLiveRecording}
                className={`absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full px-6 py-3 font-extrabold text-sm shadow-xl transition ${
                  isRecordingLive ? 'bg-red-600 text-white animate-pulse' : 'bg-white text-slate-950'
                }`}
              >
                {isRecordingLive ? '■ Stop & Save Clip' : '● Start Recording'}
              </button>
            </>
          ) : activeVideo ? (
            <>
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

              <SPenCanvas
                active={drawMode}
                strokes={replayStrokes ?? activeVideo.markups}
                currentTimeSec={currentTimeSec}
                durationSec={durationSec}
                onAddStroke={handleAddStroke}
                onUndo={handleUndoStroke}
                onClear={handleClearStrokes}
              />
            </>
          ) : (
            <div className="text-center p-8 text-slate-400 space-y-2">
              <VideoIcon className="w-10 h-10 mx-auto text-cyan-500/60" />
              <p className="text-sm font-semibold text-white">No video selected yet</p>
              <p className="text-xs">Tap Record Live or Import Video to start analyzing swings & throws.</p>
            </div>
          )}
          </div>

          {/* Play, Rewind, Slow-Mo, Slider, S-Pen Draw & Voiceover Glued Directly Under Video */}
          <BottomControlDock
            compact
            isPlaying={isPlaying}
            currentTimeSec={currentTimeSec}
            durationSec={durationSec}
            playbackRate={playbackRate}
            drawMode={drawMode}
            isRecordingVoiceover={isRecordingVoiceover}
            voiceoverElapsedSec={voiceoverElapsedSec}
            phases={activeVideo?.report?.phases}
            activeView="video"
            canRecordVoiceover={isCoach}
            onTogglePlay={() => onPlayingChange(!isPlaying)}
            onRewind={() => handleSeek(Math.max(0, currentTimeSec - 0.5))}
            onStepFrame={(dir) => handleSeek(currentTimeSec + dir * 0.04)}
            onSeek={handleSeek}
            onChangeRate={(rate) => {
              onPlaybackRateChange(rate);
              recordBreakdownEvent({ videoTimeSec: currentTimeSec, playbackRate: rate, activeTab: 'video' });
            }}
            onToggleDraw={onToggleDraw}
            onToggleVoiceover={handleToggleVoiceover}
            onSwitchView={(target) => {
              if (target === 'deep-analysis') onSwitchToDeepAnalysis();
            }}
          />
        </div>

        {/* Single-Rep Trim Window Bar (placed below controls so video + playback stay together) */}
        {activeVideo && activeVideo.durationSec > 2 && (
          <div className="hud-panel rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-semibold text-slate-300 inline-flex items-center gap-1.5">
              <Scissors className="w-3.5 h-3.5 text-cyan-400" />
              Single-Rep Analysis Window (max 10s):
            </span>
            <div className="flex items-center gap-3">
              <label className="text-slate-400">
                Start:
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={activeVideo.durationSec}
                  value={activeVideo.trimStartSec}
                  onChange={(e) => {
                    const next = clampTrimWindow(
                      Number(e.target.value),
                      activeVideo.trimEndSec,
                      activeVideo.durationSec
                    );
                    onSaveVideo({ ...activeVideo, ...next });
                  }}
                  className="ml-1.5 w-16 rounded bg-slate-900 border border-slate-700 px-1.5 py-0.5 text-white"
                />
                s
              </label>
              <label className="text-slate-400">
                End:
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={activeVideo.durationSec}
                  value={activeVideo.trimEndSec}
                  onChange={(e) => {
                    const next = clampTrimWindow(
                      activeVideo.trimStartSec,
                      Number(e.target.value),
                      activeVideo.durationSec
                    );
                    onSaveVideo({ ...activeVideo, ...next });
                  }}
                  className="ml-1.5 w-16 rounded bg-slate-900 border border-slate-700 px-1.5 py-0.5 text-white"
                />
                s
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Right Sidebar: Student Saved Video Library + Voiceover Breakdowns */}
      <div className="lg:col-span-3 space-y-4">
        <div className="hud-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
              <Film className="w-4 h-4 text-cyan-400" />
              Saved Clips ({filteredVideos.length})
            </h3>
            <select
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value as 'all' | MechanicMode)}
              className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-[11px] text-slate-200"
            >
              <option value="all">All</option>
              <option value="hitting">Hitting</option>
              <option value="pitching">Pitching</option>
              <option value="catching">Catching</option>
            </select>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {filteredVideos.map((v) => {
              const selected = activeVideo?.id === v.id;
              const isConfirming = confirmDeleteId === v.id;
              return (
                <div
                  key={v.id}
                  className={`rounded-xl p-2.5 border transition flex items-start justify-between gap-2 ${
                    selected
                      ? 'bg-cyan-500/15 border-cyan-400/60'
                      : 'bg-slate-900/70 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectVideo(v)}
                    className="flex-1 text-left min-w-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white truncate">{v.title}</span>
                      <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 shrink-0">
                        {v.mode}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                      <span>{v.durationSec.toFixed(1)}s · {v.handedness}</span>
                      <span>{v.markups.length} marks</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteClip(v)}
                    aria-label={`Delete ${v.title}`}
                    title={isConfirming ? 'Click again to permanently delete this clip' : 'Delete this clip'}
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

        {/* Saved Coach Voiceover Breakdowns */}
        {activeVideo && (
          <div className="hud-panel rounded-2xl p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
              <Volume2 className="w-4 h-4 text-rose-400" />
              Voiceover Breakdowns ({activeVideo.breakdowns.length})
            </h3>
            {activeVideo.breakdowns.length === 0 ? (
              <p className="text-xs text-slate-400">
                {isCoach
                  ? 'Tap "Voiceover" in the bottom dock to narrate while scrubbing & drawing with your S-Pen.'
                  : 'Coach voiceover breakdowns will appear here when published.'}
              </p>
            ) : (
              <div className="space-y-2">
                {activeVideo.breakdowns.map((bd) => (
                  <button
                    key={bd.id}
                    type="button"
                    onClick={() => handlePlayBreakdown(bd)}
                    className={`w-full flex items-center justify-between rounded-xl p-2.5 border text-left transition ${
                      playingBreakdownId === bd.id
                        ? 'bg-rose-500/20 border-rose-400/60 text-white'
                        : 'bg-slate-900/80 border-slate-800 hover:border-cyan-400/50 text-slate-200'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold">{bd.title}</div>
                      <div className="text-[10px] text-slate-400">
                        {Math.round(bd.durationMs / 1000)}s · Synced Audio + S-Pen
                      </div>
                    </div>
                    <PlayCircle className="w-5 h-5 text-cyan-300 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
