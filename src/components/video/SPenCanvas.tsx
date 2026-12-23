import React, { useEffect, useRef, useState } from 'react';
import { Circle, Eraser, Hand, Minus, PenTool, RotateCcw, Triangle } from 'lucide-react';
import type { MarkupPoint, MarkupStroke, MarkupTool } from '../../types/domain';

interface SPenCanvasProps {
  active: boolean;
  strokes: MarkupStroke[];
  currentTimeSec: number;
  durationSec: number;
  onAddStroke: (stroke: MarkupStroke) => void;
  onUndo: () => void;
  onClear: () => void;
}

const COLORS = ['#00E5FF', '#22C55E', '#EAB308', '#F97316', '#EF4444', '#FFFFFF'];

function calcAngleDeg(a: MarkupPoint, vertex: MarkupPoint, c: MarkupPoint): number {
  const v1x = a.x - vertex.x;
  const v1y = a.y - vertex.y;
  const v2x = c.x - vertex.x;
  const v2y = c.y - vertex.y;
  const mag = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (mag < 1e-5) return 0;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / mag));
  return Math.round((Math.acos(cos) * 180) / Math.PI);
}

export const SPenCanvas: React.FC<SPenCanvasProps> = ({
  active,
  strokes,
  currentTimeSec,
  durationSec,
  onAddStroke,
  onUndo,
  onClear,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<MarkupTool>('pen');
  const [color, setColor] = useState('#00E5FF');
  const [palmReject, setPalmReject] = useState(false);
  const [stylusDetected, setStylusDetected] = useState(false);
  const [draftStroke, setDraftStroke] = useState<MarkupStroke | null>(null);
  const [anglePts, setAnglePts] = useState<MarkupPoint[]>([]);
  const drawingRef = useRef(false);

  const renderStrokes = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    ctx.clearRect(0, 0, width, height);
    const visible = strokes.filter(
      (s) => currentTimeSec >= s.startTimeSec - 0.05 && currentTimeSec <= s.endTimeSec + 0.05
    );
    const allToDraw = draftStroke ? [...visible, draftStroke] : visible;

    for (const s of allToDraw) {
      if (!s.points.length) continue;
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 8;

      if (s.tool === 'pen') {
        for (let i = 1; i < s.points.length; i++) {
          const prev = s.points[i - 1];
          const curr = s.points[i];
          const pressure = curr.pressure && curr.pressure > 0 ? curr.pressure : 0.55;
          ctx.lineWidth = Math.max(2, s.width * (0.6 + pressure * 1.25));
          ctx.beginPath();
          ctx.moveTo(prev.x * width, prev.y * height);
          ctx.lineTo(curr.x * width, curr.y * height);
          ctx.stroke();
        }
      } else if (s.tool === 'line' && s.points.length >= 2) {
        const a = s.points[0];
        const b = s.points[s.points.length - 1];
        ctx.lineWidth = s.width;
        ctx.beginPath();
        ctx.moveTo(a.x * width, a.y * height);
        ctx.lineTo(b.x * width, b.y * height);
        ctx.stroke();
      } else if (s.tool === 'circle' && s.points.length >= 2) {
        const a = s.points[0];
        const b = s.points[s.points.length - 1];
        const rx = Math.abs(b.x - a.x) * width;
        const ry = Math.abs(b.y - a.y) * height;
        const r = Math.hypot(rx, ry);
        ctx.lineWidth = s.width;
        ctx.beginPath();
        ctx.arc(a.x * width, a.y * height, r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (s.tool === 'angle' && s.points.length >= 2) {
        ctx.lineWidth = s.width;
        ctx.beginPath();
        ctx.moveTo(s.points[0].x * width, s.points[0].y * height);
        for (let i = 1; i < s.points.length; i++) {
          ctx.lineTo(s.points[i].x * width, s.points[i].y * height);
        }
        ctx.stroke();
        if (s.points.length >= 3) {
          const deg = calcAngleDeg(s.points[0], s.points[1], s.points[2]);
          const vx = s.points[1].x * width;
          const vy = s.points[1].y * height;
          ctx.shadowBlur = 0;
          ctx.fillStyle = 'rgba(5,9,20,0.85)';
          ctx.fillRect(vx + 8, vy - 22, 46, 22);
          ctx.fillStyle = s.color;
          ctx.font = 'bold 12px monospace';
          ctx.fillText(`${deg}°`, vx + 14, vy - 7);
        }
      }
      ctx.restore();
    }

    // Pending angle helper dots
    if (anglePts.length > 0) {
      ctx.save();
      ctx.fillStyle = color;
      for (const pt of anglePts) {
        ctx.beginPath();
        ctx.arc(pt.x * width, pt.y * height, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const drawAll = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderStrokes(ctx, rect.width, rect.height);
    };
    drawAll();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(drawAll) : null;
    ro?.observe(canvas);
    return () => ro?.disconnect();
  }, [strokes, draftStroke, anglePts, currentTimeSec, color]);

  const toNormPoint = (e: React.PointerEvent<HTMLCanvasElement>): MarkupPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
      pressure: e.pressure || 0.5,
    };
  };

  const shouldRejectPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'pen') {
      if (!stylusDetected) {
        setStylusDetected(true);
        setPalmReject(true);
      }
      return false;
    }
    if (palmReject && e.pointerType === 'touch') {
      return true;
    }
    return false;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!active || shouldRejectPointer(e)) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNormPoint(e);

    if (tool === 'angle') {
      const next = [...anglePts, pt];
      if (next.length === 3) {
        onAddStroke({
          id: `stk-${Date.now()}`,
          tool: 'angle',
          color,
          width: 3,
          points: next,
          startTimeSec: 0,
          endTimeSec: Math.max(10, durationSec),
        });
        setAnglePts([]);
      } else {
        setAnglePts(next);
      }
      return;
    }

    drawingRef.current = true;
    setDraftStroke({
      id: `stk-${Date.now()}`,
      tool,
      color,
      width: 3.5,
      points: [pt],
      startTimeSec: 0,
      endTimeSec: Math.max(10, durationSec),
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!active || !drawingRef.current || !draftStroke || shouldRejectPointer(e)) return;
    e.preventDefault();
    const pt = toNormPoint(e);
    setDraftStroke((prev) => {
      if (!prev) return null;
      if (prev.tool === 'pen') {
        return { ...prev, points: [...prev.points, pt] };
      }
      return { ...prev, points: [prev.points[0], pt] };
    });
  };

  const handlePointerUp = () => {
    if (!drawingRef.current || !draftStroke) return;
    drawingRef.current = false;
    if (draftStroke.points.length >= 2) {
      onAddStroke(draftStroke);
    }
    setDraftStroke(null);
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        onPointerEnter={(e) => {
          if (e.pointerType === 'pen' && !stylusDetected) {
            setStylusDetected(true);
            setPalmReject(true);
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ touchAction: active ? 'none' : 'auto' }}
        className={`absolute inset-0 w-full h-full z-20 ${
          active ? 'cursor-crosshair pointer-events-auto' : 'pointer-events-none'
        }`}
      />

      {active && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center gap-1.5 rounded-2xl bg-slate-950/92 border border-cyan-400/40 px-3 py-2 shadow-xl backdrop-blur-md">
          {(
            [
              { id: 'pen', icon: PenTool, label: 'Pen' },
              { id: 'line', icon: Minus, label: 'Line' },
              { id: 'angle', icon: Triangle, label: 'Angle' },
              { id: 'circle', icon: Circle, label: 'Circle' },
            ] as const
          ).map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTool(id);
                setAnglePts([]);
              }}
              title={label}
              className={`p-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition ${
                tool === id ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{label}</span>
            </button>
          ))}

          <div className="w-px h-5 bg-slate-700 mx-0.5" />

          <div className="flex items-center gap-1">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Ink color ${c}`}
                onClick={() => setColor(c)}
                style={{ backgroundColor: c }}
                className={`w-5 h-5 rounded-full border-2 transition ${
                  color === c ? 'border-white scale-110' : 'border-slate-800'
                }`}
              />
            ))}
          </div>

          <div className="w-px h-5 bg-slate-700 mx-0.5" />

          <button
            type="button"
            onClick={() => setPalmReject((v) => !v)}
            title="S-Pen Palm Rejection Lock (ignores finger/palm touches)"
            className={`px-2 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition ${
              palmReject
                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                : 'bg-slate-800 text-slate-400'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
            <span>{palmReject ? 'S-Pen Only' : 'Touch+Pen'}</span>
          </button>

          <button
            type="button"
            onClick={onUndo}
            title="Undo last stroke"
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClear}
            title="Clear all drawings"
            className="p-2 rounded-lg text-rose-400 hover:bg-slate-800"
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
};
