"use client";

import React, { useEffect, useRef, useState } from "react";
import { Eraser, PencilSimple, Trash } from "@phosphor-icons/react";

export interface Stroke {
  color: string;
  size: number;
  points: { x: number; y: number }[];
  stamp?: string;
}

interface Props {
  strokes: Stroke[];
  onEmitStroke: (stroke: Stroke) => void;
  onClear: () => void;
}

const NOTATION_STAMPS = ["𝄞", "𝄢", "♯", "♭", "♮", "𝄐", "♩", "♪"];
const COLORS = ["#42D6C3", "#FFD45C", "#FF7185", "#9B7BFF", "#65B8F5"];

export function WhiteboardPanel({ strokes, onEmitStroke, onClear }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [color, setColor] = useState("#42D6C3");
  const [size, setSize] = useState(3);
  const [activeStamp, setActiveStamp] = useState<string | null>(null);
  const currentPoints = useRef<{ x: number; y: number }[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "#362B5C";
    ctx.lineWidth = 1;
    [70, 90, 110, 130, 150].forEach((y) => {
      ctx.beginPath();
      ctx.moveTo(16, y);
      ctx.lineTo(canvas.width - 16, y);
      ctx.stroke();
    });

    for (const s of strokes) {
      if (s.stamp && s.points[0]) {
        ctx.fillStyle = s.color;
        ctx.font = "28px serif";
        ctx.fillText(s.stamp, s.points[0].x - 8, s.points[0].y + 8);
        continue;
      }
      if (!s.points || s.points.length < 2) continue;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.size;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) ctx.lineTo(s.points[i].x, s.points[i].y);
      ctx.stroke();
    }
  }, [strokes]);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getPos(e);
    if (activeStamp) {
      onEmitStroke({ color, size, points: [pt], stamp: activeStamp });
      return;
    }
    setDrawing(true);
    currentPoints.current = [pt];
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing || activeStamp) return;
    const pt = getPos(e);
    currentPoints.current.push(pt);
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d");
    if (ctx && currentPoints.current.length >= 2) {
      const a = currentPoints.current[currentPoints.current.length - 2];
      ctx.strokeStyle = color;
      ctx.lineWidth = size;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    }
  };

  const onPointerUp = () => {
    if (!drawing) return;
    setDrawing(false);
    if (currentPoints.current.length >= 2) onEmitStroke({ color, size, points: [...currentPoints.current] });
    currentPoints.current = [];
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => { setActiveStamp(null); setSize(3); }} className={`p-1.5 rounded-lg border cursor-pointer ${!activeStamp && size === 3 ? "bg-[#7954E8] border-[#9B7BFF] text-white" : "bg-[#271F42] border-[#362B5C] text-[#D7CEEA]"}`} title="Pen">
            <PencilSimple size={15} />
          </button>
          <button type="button" onClick={() => { setActiveStamp(null); setColor("#141024"); setSize(16); }} className="p-1.5 rounded-lg border bg-[#271F42] border-[#362B5C] text-[#D7CEEA] cursor-pointer" title="Eraser">
            <Eraser size={15} />
          </button>
          {COLORS.map((c) => (
            <button key={c} type="button" onClick={() => { setColor(c); setSize(3); }} className={`w-5 h-5 rounded-full border-2 cursor-pointer transition ${color === c ? "border-white scale-115" : "border-transparent"}`} style={{ backgroundColor: c }} aria-label={`Color ${c}`} />
          ))}
        </div>

        <div className="flex items-center gap-1">
          {NOTATION_STAMPS.map((st) => (
            <button key={st} type="button" onClick={() => setActiveStamp(activeStamp === st ? null : st)} className={`w-7 h-7 rounded-lg text-sm cursor-pointer ${activeStamp === st ? "bg-[#7954E8] text-white" : "bg-[#271F42] text-[#E6DCFF] hover:bg-[#362B5C]"}`} title={`Stamp ${st}`}>
              {st}
            </button>
          ))}
          <button type="button" onClick={onClear} className="ml-1 p-1.5 rounded-lg bg-[#271F42] hover:bg-[#FF7185] text-[#E6DCFF] hover:text-white cursor-pointer" title="Clear board">
            <Trash size={15} />
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={640}
        height={240}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        className="w-full h-52 rounded-2xl border border-[#362B5C] bg-[#141024] touch-none cursor-crosshair"
      />
      <p className="text-[11px] text-[#9C92BA]">Shared notation canvas synced live across every student in this room.</p>
    </div>
  );
}
