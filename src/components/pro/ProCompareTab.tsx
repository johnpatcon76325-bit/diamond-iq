import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Film,
  FlipHorizontal2,
  Gauge,
  Layers,
  Lock,
  Pause,
  PenTool,
  Play,
  Plus,
  RotateCcw,
  Save,
  SkipBack,
  SkipForward,
  SplitSquareHorizontal,
  Trash2,
  Upload,
  Video as VideoIcon,
  Wrench,
} from 'lucide-react';
import type {
  Handedness,
  MarkupStroke,
  MechanicMode,
  ProReference,
  StudentProfile,
  VideoClip,
} from '../../types/domain';
import { SPenCanvas } from '../video/SPenCanvas';
import { findNearestFrameIndex } from '../hologram/hologramUtils';

interface ProCompareTabProps {
  student: StudentProfile;
  video: VideoClip | null;
  resolvedStudentVideoUrl: string;
  customProRefs: ProReference[];
  isCoach: boolean;
  onSaveProReference: (ref: ProReference, blob?: Blob) => Promise<void>;
  onDeleteProReference: (refId: string) => Promise<void>;
  onResolveMediaUrl: (url: string) => Promise<string>;
  onSaveStudentVideo: (video: VideoClip) => Promise<void>;
}

const SPEEDS = [1, 0.5, 0.25, 0.1];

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

export const ProCompareTab: React.FC<ProCompareTabProps> = ({
  student,
  video,
  resolvedStudentVideoUrl,
  customProRefs,
  isCoach,
  onSaveProReference,
  onDeleteProReference,
  onResolveMediaUrl,
  onSaveStudentVideo,
}) => {
  const mode: MechanicMode = video?.mode ?? 'hitting';
  const hand: Handedness = video?.handedness ?? student.bats;

  const studentVideoRef = useRef<HTMLVideoElement | null>(null);
  const proVideoRef = useRef<HTMLVideoElement | null>(null);
  const studentSampleCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [modeFilter, setModeFilter] = useState<'all' | MechanicMode>('all');
  const uploadedPros = useMemo(
    () =>
      customProRefs.filter(
        (p) => Boolean(p.videoUrl) && (modeFilter === 'all' || p.mode === modeFilter)
      ),
    [customProRefs, modeFilter]
  );

  const [selectedProId, setSelectedProId] = useState<string>(uploadedPros[0]?.id ?? '');
  const [resolvedProUrl, setResolvedProUrl] = useState<string>('');
  const [proDurationSec, setProDurationSec] = useState<number>(2.5);
  const [studentDurationSec, setStudentDurationSec] = useState<number>(video?.durationSec ?? 2.0);

  // Upload form state for single or batch (8-9+) Pro Player clips
  const [proNameDraft, setProNameDraft] = useState('');
  const [proModeDraft, setProModeDraft] = useState<MechanicMode>(mode);
  const [proHandDraft, setProHandDraft] = useState<Handedness>(hand);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadingBatch, setUploadingBatch] = useState<{ current: number; total: number } | null>(null);
  const [editingProId, setEditingProId] = useState<string | null>(null);
  const [editProNameDraft, setEditProNameDraft] = useState('');
  const [confirmDeleteProId, setConfirmDeleteProId] = useState<string | null>(null);

  // Comparison view, mirroring, sync points, and dual playback state
  const [viewMode, setViewMode] = useState<'side-by-side' | 'overlay'>('side-by-side');
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0.48);
  const [mirrorStudent, setMirrorStudent] = useState(false);
  const [mirrorPro, setMirrorPro] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(0.5);
  const [masterTimeSec, setMasterTimeSec] = useState<number>(0);
  const [studentSyncAnchor, setStudentSyncAnchor] = useState<number>(0);
  const [proSyncAnchor, setProSyncAnchor] = useState<number>(0);
  const [proOffsetSec, setProOffsetSec] = useState<number>(0);

  // Quick S-Pen telestrator overlay across the comparison stage
  const [drawMode, setDrawMode] = useState(false);
  const [compareStrokes, setCompareStrokes] = useState<MarkupStroke[]>([]);

  // Coach-editable notes per pro clip & student comparison takeaway
  const [proPointInput, setProPointInput] = useState('');
  const [studentCueDraft, setStudentCueDraft] = useState(video?.coachNotes ?? '');
  const [savedCueToast, setSavedCueToast] = useState(false);

  const selectedPro = useMemo(
    () => uploadedPros.find((p) => p.id === selectedProId) ?? uploadedPros[0] ?? null,
    [uploadedPros, selectedProId]
  );

  useEffect(() => {
    if (selectedPro && selectedPro.id !== selectedProId) {
      setSelectedProId(selectedPro.id);
    }
  }, [selectedPro, selectedProId]);

  useEffect(() => {
    setStudentDurationSec(video?.durationSec ?? 2.0);
    setStudentCueDraft(video?.coachNotes ?? '');
    setMasterTimeSec(0);
    setStudentSyncAnchor(0);
    setIsPlaying(false);
  }, [video?.id]);

  // Resolve real Pro video URL from IndexedDB or Firebase Storage
  useEffect(() => {
    let active = true;
    if (!selectedPro?.videoUrl) {
      setResolvedProUrl('');
      return;
    }
    onResolveMediaUrl(selectedPro.videoUrl).then((url) => {
      if (active) setResolvedProUrl(url);
    });
    return () => {
      active = false;
    };
  }, [selectedPro?.id, selectedPro?.videoUrl, onResolveMediaUrl]);

  const isStudentSample = Boolean(!resolvedStudentVideoUrl || resolvedStudentVideoUrl.startsWith('sample://'));
  const masterDuration = Math.max(0.5, studentDurationSec, selectedPro ? proDurationSec : 0.5);

  // Compute synced times for Student and Pro videos using locked anchors + fine offset
  const studentTargetTime = Math.max(0, Math.min(studentDurationSec, masterTimeSec));
  const syncDelta = proSyncAnchor - studentSyncAnchor + proOffsetSec;
  const proTargetTime = Math.max(0, Math.min(proDurationSec, masterTimeSec + syncDelta));

  // Keep both HTML5 <video> elements synced to playback speed and master clock
  useEffect(() => {
    const sv = studentVideoRef.current;
    const pv = proVideoRef.current;
    if (sv && !isStudentSample) sv.playbackRate = playbackRate;
    if (pv && resolvedProUrl) pv.playbackRate = playbackRate;
  }, [playbackRate, isStudentSample, resolvedProUrl]);

  useEffect(() => {
    const sv = studentVideoRef.current;
    const pv = proVideoRef.current;
    if (!isPlaying) {
      sv?.pause();
      pv?.pause();
      return;
    }
    if (sv && !isStudentSample) {
      if (Math.abs(sv.currentTime - studentTargetTime) > 0.08) sv.currentTime = studentTargetTime;
      sv.play().catch(() => undefined);
    }
    if (pv && resolvedProUrl) {
      if (Math.abs(pv.currentTime - proTargetTime) > 0.08) pv.currentTime = proTargetTime;
      pv.play().catch(() => undefined);
    }

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = ((now - last) / 1000) * playbackRate;
      last = now;
      setMasterTimeSec((prev) => {
        const next = prev + dt;
        if (next >= masterDuration) {
          if (sv && !isStudentSample) sv.currentTime = 0;
          if (pv && resolvedProUrl) {
            pv.currentTime = Math.max(0, Math.min(proDurationSec, syncDelta));
          }
          return 0;
        }
        return Number(next.toFixed(3));
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, playbackRate, masterDuration, isStudentSample, resolvedProUrl, syncDelta, proDurationSec]);

  // Scrub both videos cleanly when paused or seeking
  const seekMaster = (t: number) => {
    const clamped = Math.max(0, Math.min(masterDuration, t));
    setMasterTimeSec(clamped);
    const sv = studentVideoRef.current;
    const pv = proVideoRef.current;
    if (sv && !isStudentSample) {
      sv.currentTime = Math.max(0, Math.min(studentDurationSec, clamped));
    }
    if (pv && resolvedProUrl) {
      pv.currentTime = Math.max(0, Math.min(proDurationSec, clamped + syncDelta));
    }
  };

  // Render clean sample cage figure only when student clip is a built-in demo clip
  useEffect(() => {
    if (!isStudentSample || !video || !studentSampleCanvasRef.current) return;
    const canvas = studentSampleCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a1222');
    bg.addColorStop(1, '#12261e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const frames = video.poseFrames;
    if (frames.length) {
      const idx = findNearestFrameIndex(frames, studentTargetTime);
      const ratio = frames.length > 1 ? idx / (frames.length - 1) : 0;
      const lms = frames[idx].landmarks2D;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 10;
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
        ctx.arc(nose.x * w, nose.y * h, 15, 0, Math.PI * 2);
        ctx.fill();
      }
      if (video.mode === 'hitting' && lms[15] && lms[16]) {
        const hx = ((lms[15].x + lms[16].x) / 2) * w;
        const hy = ((lms[15].y + lms[16].y) / 2) * h;
        const ang = -2.1 + ratio * 3.7;
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx + Math.cos(ang) * 85, hy + Math.sin(ang) * 85);
        ctx.stroke();
      }
    }
  }, [isStudentSample, video, studentTargetTime]);

  const probeVideoDuration = (file: File): Promise<number> => {
    const tempUrl = URL.createObjectURL(file);
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.src = tempUrl;
    return new Promise<number>((resolve) => {
      const timer = setTimeout(() => {
        URL.revokeObjectURL(tempUrl);
        resolve(3.0);
      }, 3000);
      probe.onloadedmetadata = () => {
        clearTimeout(timer);
        const dur = Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 3.0;
        URL.revokeObjectURL(tempUrl);
        resolve(dur);
      };
      probe.onerror = () => {
        clearTimeout(timer);
        URL.revokeObjectURL(tempUrl);
        resolve(3.0);
      };
    });
  };

  const formatFileNameAsProTitle = (filename: string): string => {
    const stripped = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    if (!stripped) return 'Pro Player Clip';
    return stripped.replace(/\b\w/g, (ch) => ch.toUpperCase());
  };

  const handleUploadProClips = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    setUploadingBatch({ current: 0, total: files.length });
    let lastUploadedId = '';
    let lastDur = 3.0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setUploadingBatch({ current: i + 1, total: files.length });
      const displayName =
        files.length === 1 && proNameDraft.trim()
          ? proNameDraft.trim()
          : formatFileNameAsProTitle(file.name);

      const dur = await probeVideoDuration(file);
      const refId = `pro-video-${Date.now()}-${i}`;
      const newRef: ProReference = {
        id: refId,
        name: displayName,
        subtitle: `${proModeDraft.toUpperCase()} · ${proHandDraft}H · ${dur.toFixed(1)}s`,
        mode: proModeDraft,
        handedness: proHandDraft,
        isBuiltIn: false,
        syncFrameSec: Number((dur / 2).toFixed(2)),
        poseFrames: [],
        benchmarkMetrics: {
          peakRearLoadPct: 72,
          contactFrontLoadPct: 70,
          hipShoulderSeparationDeg: 40,
          targetPowerScore: 95,
        },
        keyPoints: [
          'Head stays quiet through load and contact/release.',
          'Hips initiate cleanly ahead of upper-body rotation.',
        ],
      };
      await onSaveProReference(newRef, file);
      lastUploadedId = refId;
      lastDur = dur;
    }

    setUploadingBatch(null);
    if (lastUploadedId) setSelectedProId(lastUploadedId);
    setProNameDraft('');
    setProDurationSec(lastDur);
    setProSyncAnchor(0);
    setProOffsetSec(0);
    setUploadStatus(
      files.length === 1
        ? `Saved Pro Video to database — ready to compare side-by-side!`
        : `Saved ${files.length} Pro Player videos into your Pro Compare database! Pick any clip below to contrast.`
    );
    e.target.value = '';
  };

  const handleRenameProClip = async (e: React.FormEvent, pro: ProReference) => {
    e.preventDefault();
    if (!editProNameDraft.trim()) return;
    await onSaveProReference({ ...pro, name: editProNameDraft.trim() });
    setEditingProId(null);
  };

  const handleDeleteProClip = async (pro: ProReference) => {
    if (confirmDeleteProId !== pro.id) {
      setConfirmDeleteProId(pro.id);
      return;
    }
    setConfirmDeleteProId(null);
    await onDeleteProReference(pro.id);
    setUploadStatus(`Removed "${pro.name}" from Pro Compare database.`);
  };

  const handleAddProKeyPoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPro || !proPointInput.trim()) return;
    await onSaveProReference({
      ...selectedPro,
      keyPoints: [...selectedPro.keyPoints, proPointInput.trim()],
    });
    setProPointInput('');
  };

  const handleSaveStudentComparisonNotes = async () => {
    if (!video) return;
    await onSaveStudentVideo({ ...video, coachNotes: studentCueDraft, reviewedByCoach: true });
    setSavedCueToast(true);
    setTimeout(() => setSavedCueToast(false), 2000);
  };

  const nextSpeed = () => {
    const idx = SPEEDS.indexOf(playbackRate);
    setPlaybackRate(SPEEDS[(idx + 1) % SPEEDS.length]);
  };

  return (
    <div className="space-y-4">
      {/* Header & Real Pro Video Upload Bar */}
      <div className="hud-panel rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <SplitSquareHorizontal className="w-5 h-5 text-cyan-400" />
              <span>Pro Video Comparison Lab</span>
            </h2>
            <p className="text-xs text-slate-400">
              Upload real swings or throws from pro players and contrast them frame-by-frame directly against {student.name}’s real video.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter pro clips by mechanic"
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value as 'all' | MechanicMode)}
              className="rounded-xl bg-slate-900 border border-slate-700 px-2.5 py-2 text-xs text-slate-200"
            >
              <option value="all">All Mechanics</option>
              <option value="hitting">Hitting</option>
              <option value="pitching">Pitching</option>
              <option value="catching">Catching</option>
            </select>

            {uploadedPros.length > 0 && (
              <select
                aria-label="Select uploaded pro video"
                value={selectedPro?.id ?? ''}
                onChange={(e) => {
                  setSelectedProId(e.target.value);
                  setProSyncAnchor(0);
                  setProOffsetSec(0);
                }}
                className="rounded-xl bg-slate-900 border border-amber-400/45 px-3 py-2 text-xs font-bold text-amber-200"
              >
                {uploadedPros.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.handedness}H)
                  </option>
                ))}
              </select>
            )}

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
                onClick={() => setViewMode('overlay')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  viewMode === 'overlay' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Video Overlay
              </button>
            </div>
          </div>
        </div>

        {/* Coach Pro Swing Database Bulk Upload Strip (1 or 8–9+ pro videos at once) */}
        {isCoach && (
          <div className="rounded-xl bg-slate-950/80 border border-cyan-500/25 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-amber-300 flex items-center gap-1.5">
                <Film className="w-3.5 h-3.5" />
                Admin Pro Swing Database ({customProRefs.filter((p) => Boolean(p.videoUrl)).length} saved)
              </span>
              <span className="text-slate-400">
                Select 1 video or highlight 8–9+ pro swings at once to stock your coach comparison library.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={proNameDraft}
                onChange={(e) => setProNameDraft(e.target.value)}
                placeholder="Optional name for single clip (batch uploads auto-name from filenames)"
                className="flex-1 min-w-[210px] rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
              />
              <select
                aria-label="Pro clip mechanic"
                value={proModeDraft}
                onChange={(e) => setProModeDraft(e.target.value as MechanicMode)}
                className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="hitting">Hitting</option>
                <option value="pitching">Pitching</option>
                <option value="catching">Catching</option>
              </select>
              <select
                aria-label="Pro clip handedness"
                value={proHandDraft}
                onChange={(e) => setProHandDraft(e.target.value as Handedness)}
                className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="R">Right (R)</option>
                <option value="L">Left (L)</option>
              </select>
              <label className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold px-3.5 py-1.5 text-xs cursor-pointer transition">
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploadingBatch
                    ? `Uploading ${uploadingBatch.current}/${uploadingBatch.total}...`
                    : 'Upload Pro Videos (Batch)'}
                </span>
                <input
                  type="file"
                  accept="video/*"
                  multiple
                  onChange={handleUploadProClips}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        )}

        {/* Clickable Pro Swing Database Picker (choose from all 8–9+ saved pro swings) */}
        {uploadedPros.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-1">
            {uploadedPros.map((pro) => {
              const isSelected = selectedPro?.id === pro.id;
              const isEditing = editingProId === pro.id;
              const isConfirmingDel = confirmDeleteProId === pro.id;
              return (
                <div
                  key={pro.id}
                  className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition ${
                    isSelected
                      ? 'bg-amber-400/15 border-amber-400/70'
                      : 'bg-slate-900/75 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {isEditing && isCoach ? (
                    <form
                      onSubmit={(e) => handleRenameProClip(e, pro)}
                      className="flex items-center gap-1.5 flex-1"
                    >
                      <input
                        type="text"
                        value={editProNameDraft}
                        onChange={(e) => setEditProNameDraft(e.target.value)}
                        className="flex-1 rounded bg-slate-950 border border-amber-400/50 px-2 py-1 text-xs text-white"
                      />
                      <button
                        type="submit"
                        className="rounded bg-amber-400 text-slate-950 font-bold px-2 py-1 text-[10px]"
                      >
                        Save
                      </button>
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedProId(pro.id);
                          setProSyncAnchor(0);
                          setProOffsetSec(0);
                        }}
                        className="flex-1 text-left min-w-0"
                      >
                        <div className="text-xs font-bold text-white truncate">{pro.name}</div>
                        <div className="text-[10px] font-mono text-amber-300/90 truncate">
                          {pro.subtitle}
                        </div>
                      </button>
                      {isCoach && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProId(pro.id);
                              setEditProNameDraft(pro.name);
                            }}
                            aria-label={`Rename ${pro.name}`}
                            className="p-1 rounded text-slate-400 hover:text-amber-300"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProClip(pro)}
                            aria-label={`Delete pro clip ${pro.name}`}
                            className={`rounded px-1.5 py-1 text-[10px] font-bold transition ${
                              isConfirmingDel
                                ? 'bg-rose-600 text-white'
                                : 'text-slate-500 hover:text-rose-400'
                            }`}
                          >
                            {isConfirmingDel ? 'Delete?' : <Trash2 className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {uploadStatus && (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-3.5 py-2 text-xs text-emerald-200">
            {uploadStatus}
          </div>
        )}
      </div>

      {/* Unified Dual Real-Video Stage + Synced Controls Glued Underneath */}
      <div className="rounded-2xl overflow-hidden bg-black border border-cyan-500/30 shadow-2xl">
        <div className="relative">
          {viewMode === 'side-by-side' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-cyan-500/25">
              {/* LEFT: Student Real Video */}
              <div className="flex flex-col bg-black">
                <div className="px-3 py-2 bg-[#060f20] border-b border-cyan-500/20 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-cyan-300 truncate">
                    STUDENT: {student.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMirrorStudent((m) => !m)}
                      title="Mirror / flip student video horizontally"
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold border transition ${
                        mirrorStudent
                          ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                          : 'bg-slate-900 border-slate-700 text-slate-300'
                      }`}
                    >
                      <FlipHorizontal2 className="w-3 h-3" />
                      Flip
                    </button>
                    <button
                      type="button"
                      onClick={() => setStudentSyncAnchor(studentTargetTime)}
                      title="Lock current student frame as sync point (e.g. foot-strike or contact)"
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 px-2 py-1 text-[10px] font-mono font-bold text-cyan-200"
                    >
                      <Lock className="w-3 h-3 text-cyan-400" />
                      Sync {studentSyncAnchor.toFixed(2)}s
                    </button>
                  </div>
                </div>

                <div className="relative h-[320px] sm:h-[380px] flex items-center justify-center bg-black overflow-hidden">
                  {video ? (
                    isStudentSample ? (
                      <canvas
                        ref={studentSampleCanvasRef}
                        width={720}
                        height={440}
                        style={{ transform: mirrorStudent ? 'scaleX(-1)' : undefined }}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <video
                        ref={studentVideoRef}
                        src={resolvedStudentVideoUrl}
                        crossOrigin="anonymous"
                        playsInline
                        muted
                        onLoadedMetadata={(e) => {
                          if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
                            setStudentDurationSec(e.currentTarget.duration);
                          }
                        }}
                        style={{ transform: mirrorStudent ? 'scaleX(-1)' : undefined }}
                        className="w-full h-full object-contain"
                      />
                    )
                  ) : (
                    <div className="text-center p-6 text-slate-400 text-xs space-y-2">
                      <VideoIcon className="w-8 h-8 mx-auto text-cyan-500/50" />
                      <p>Record or import a student clip in the Video tab first.</p>
                    </div>
                  )}
                  <span className="pointer-events-none absolute bottom-2 left-2 rounded bg-slate-950/85 px-2 py-0.5 text-[10px] font-mono text-cyan-300">
                    {studentTargetTime.toFixed(2)}s
                  </span>
                </div>
              </div>

              {/* RIGHT: Uploaded Pro Player Real Video */}
              <div className="flex flex-col bg-black">
                <div className="px-3 py-2 bg-[#0b0e1c] border-b border-amber-400/25 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-amber-300 truncate">
                    PRO: {selectedPro ? selectedPro.name : 'No Pro Video Uploaded Yet'}
                  </span>
                  {selectedPro && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setMirrorPro((m) => !m)}
                        title="Mirror / flip pro video horizontally (match RHH vs LHH)"
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold border transition ${
                          mirrorPro
                            ? 'bg-amber-400/25 border-amber-400 text-amber-100'
                            : 'bg-slate-900 border-slate-700 text-slate-300'
                        }`}
                      >
                        <FlipHorizontal2 className="w-3 h-3" />
                        Flip
                      </button>
                      <button
                        type="button"
                        onClick={() => setProSyncAnchor(proTargetTime)}
                        title="Lock current pro frame as sync point (e.g. foot-strike or contact)"
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 px-2 py-1 text-[10px] font-mono font-bold text-amber-200"
                      >
                        <Lock className="w-3 h-3 text-amber-400" />
                        Sync {proSyncAnchor.toFixed(2)}s
                      </button>
                    </div>
                  )}
                </div>

                <div className="relative h-[320px] sm:h-[380px] flex items-center justify-center bg-black overflow-hidden">
                  {selectedPro && resolvedProUrl ? (
                    <>
                      <video
                        ref={proVideoRef}
                        src={resolvedProUrl}
                        crossOrigin="anonymous"
                        playsInline
                        muted
                        onLoadedMetadata={(e) => {
                          if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
                            setProDurationSec(e.currentTarget.duration);
                          }
                        }}
                        style={{ transform: mirrorPro ? 'scaleX(-1)' : undefined }}
                        className="w-full h-full object-contain"
                      />
                      <span className="pointer-events-none absolute bottom-2 left-2 rounded bg-slate-950/85 px-2 py-0.5 text-[10px] font-mono text-amber-300">
                        {proTargetTime.toFixed(2)}s
                      </span>
                    </>
                  ) : (
                    <div className="text-center p-8 max-w-xs space-y-3">
                      <Upload className="w-10 h-10 mx-auto text-amber-400/80" />
                      <div className="text-sm font-bold text-white">Upload a Real Pro Player Clip</div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Drop in an actual MLB swing, bullpen, or catcher throw clip (.mp4, .mov, .webm) to contrast directly side-by-side against {student.name}.
                      </p>
                      {isCoach && (
                        <label className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold px-4 py-2 text-xs cursor-pointer transition">
                          <Upload className="w-4 h-4" />
                          <span>Choose Pro Video(s)</span>
                          <input type="file" accept="video/*" multiple onChange={handleUploadProClips} className="hidden" />
                        </label>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* REAL VIDEO TRANSPARENT OVERLAY MODE */
            <div className="flex flex-col bg-black">
              <div className="px-3 py-2 bg-[#060f20] border-b border-cyan-500/20 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-cyan-300">
                  REAL VIDEO OVERLAY: {student.name} + {selectedPro ? selectedPro.name : 'Upload Pro Clip'}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-amber-200 font-semibold">
                    <span>Pro Blend: {Math.round(overlayOpacity * 100)}%</span>
                    <input
                      type="range"
                      min={0.1}
                      max={0.9}
                      step={0.05}
                      value={overlayOpacity}
                      onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                      className="w-24 accent-amber-400"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setMirrorPro((m) => !m)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-[10px] font-bold text-amber-200"
                  >
                    <FlipHorizontal2 className="w-3 h-3" />
                    Flip Pro
                  </button>
                </div>
              </div>

              <div className="relative h-[360px] sm:h-[420px] flex items-center justify-center bg-black overflow-hidden">
                {video && !isStudentSample ? (
                  <video
                    ref={studentVideoRef}
                    src={resolvedStudentVideoUrl}
                    crossOrigin="anonymous"
                    playsInline
                    muted
                    style={{ transform: mirrorStudent ? 'scaleX(-1)' : undefined }}
                    className="absolute inset-0 w-full h-full object-contain"
                  />
                ) : (
                  <canvas
                    ref={studentSampleCanvasRef}
                    width={960}
                    height={540}
                    style={{ transform: mirrorStudent ? 'scaleX(-1)' : undefined }}
                    className="absolute inset-0 w-full h-full object-contain"
                  />
                )}

                {selectedPro && resolvedProUrl && (
                  <video
                    ref={proVideoRef}
                    src={resolvedProUrl}
                    crossOrigin="anonymous"
                    playsInline
                    muted
                    style={{
                      opacity: overlayOpacity,
                      transform: mirrorPro ? 'scaleX(-1)' : undefined,
                    }}
                    className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                  />
                )}
              </div>
            </div>
          )}

          {/* Optional S-Pen Drawing Canvas across Comparison Stage */}
          <SPenCanvas
            active={drawMode}
            strokes={compareStrokes}
            currentTimeSec={masterTimeSec}
            durationSec={masterDuration}
            onAddStroke={(s) => setCompareStrokes((prev) => [...prev, s])}
            onUndo={() => setCompareStrokes((prev) => prev.slice(0, -1))}
            onClear={() => setCompareStrokes([])}
          />
        </div>

        {/* Synced Dual-Video Playback Controls Docked Directly Underneath */}
        <div className="bg-[#020a18] border-t border-cyan-400/30 px-3.5 py-2.5 space-y-2 select-none">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-mono text-cyan-300 w-12">{masterTimeSec.toFixed(2)}s</span>
            <input
              aria-label="Scrub synced comparison timeline"
              type="range"
              min={0}
              max={masterDuration}
              step={0.02}
              value={Math.min(masterDuration, masterTimeSec)}
              onChange={(e) => seekMaster(Number(e.target.value))}
              className="diamond-scrub flex-1"
            />
            <span className="text-[11px] font-mono text-slate-400 w-12 text-right">
              {masterDuration.toFixed(2)}s
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => seekMaster(Math.max(0, masterTimeSec - 0.5))}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-semibold text-white"
              >
                <RotateCcw className="w-3.5 h-3.5 text-cyan-400" />
                Rewind
              </button>
              <button
                type="button"
                onClick={() => seekMaster(masterTimeSec - 0.04)}
                aria-label="Previous comparison frame"
                className="rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 p-2 text-slate-200"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold px-4 py-2 text-xs shadow-lg shadow-cyan-500/20"
              >
                {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                <span>{isPlaying ? 'Pause Sync' : 'Play Sync'}</span>
              </button>
              <button
                type="button"
                onClick={() => seekMaster(masterTimeSec + 0.04)}
                aria-label="Next comparison frame"
                className="rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 p-2 text-slate-200"
              >
                <SkipForward className="w-4 h-4" />
              </button>

              {/* Slow-Mo Speed Selector */}
              <div className="inline-flex items-center rounded-xl bg-slate-900 border border-slate-700 p-0.5">
                <button
                  type="button"
                  onClick={nextSpeed}
                  className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-bold text-cyan-300 sm:hidden"
                >
                  <Gauge className="w-3.5 h-3.5" />
                  {playbackRate}x
                </button>
                <div className="hidden sm:flex items-center gap-0.5">
                  {SPEEDS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setPlaybackRate(spd)}
                      className={`px-2 py-1.5 rounded-lg text-xs font-bold transition ${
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

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-mono text-amber-200">
                <span>Pro Offset ({proOffsetSec >= 0 ? '+' : ''}{proOffsetSec.toFixed(2)}s):</span>
                <input
                  type="range"
                  min={-1.5}
                  max={1.5}
                  step={0.02}
                  value={proOffsetSec}
                  onChange={(e) => {
                    const nextOff = Number(e.target.value);
                    setProOffsetSec(nextOff);
                    if (proVideoRef.current && resolvedProUrl) {
                      proVideoRef.current.currentTime = Math.max(
                        0,
                        Math.min(proDurationSec, masterTimeSec + (proSyncAnchor - studentSyncAnchor) + nextOff)
                      );
                    }
                  }}
                  className="w-24 accent-amber-400"
                />
              </label>

              <button
                type="button"
                onClick={() => setDrawMode((d) => !d)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition ${
                  drawMode
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-slate-800/90 hover:bg-slate-700 text-slate-100 border-slate-700'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>{drawMode ? 'Drawing On' : 'Draw Lines'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Coach Side-by-Side Comparison Breakdown Notes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="hud-panel rounded-2xl p-4 border-emerald-500/30 space-y-2.5">
          <h3 className="text-sm font-bold text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            What the Pro Does Right {selectedPro ? `(${selectedPro.name})` : ''}
          </h3>
          {selectedPro ? (
            <>
              <ul className="space-y-1.5 text-xs text-slate-200">
                {selectedPro.keyPoints.map((pt, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
              {isCoach && (
                <form onSubmit={handleAddProKeyPoint} className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={proPointInput}
                    onChange={(e) => setProPointInput(e.target.value)}
                    placeholder="Add pro mechanical checkpoint..."
                    className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 px-2.5 py-1.5 text-xs font-bold text-emerald-200"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </form>
              )}
            </>
          ) : (
            <p className="text-xs text-slate-400">
              Upload a pro player clip above to save pro mechanical checkpoints alongside the video.
            </p>
          )}
        </div>

        <div className="hud-panel rounded-2xl p-4 border-amber-500/30 space-y-2.5">
          <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
            <Wrench className="w-4 h-4" />
            Where {student.name} Can Contrast & Improve
          </h3>
          {isCoach ? (
            <>
              <textarea
                rows={3}
                value={studentCueDraft}
                onChange={(e) => setStudentCueDraft(e.target.value)}
                placeholder="Write side-by-side comparison cues for this student (e.g. Notice how the pro keeps weight inside back knee at foot-strike)..."
                className="w-full rounded-xl bg-slate-950/90 border border-slate-700 focus:border-amber-400 focus:outline-none p-2.5 text-xs text-slate-100 leading-relaxed"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveStudentComparisonNotes}
                  disabled={!video}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold px-3.5 py-1.5 text-xs transition disabled:opacity-40"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savedCueToast ? 'Saved!' : 'Save Comparison Notes'}</span>
                </button>
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
              {video?.coachNotes?.trim() || 'Coach side-by-side notes will appear here after review.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
