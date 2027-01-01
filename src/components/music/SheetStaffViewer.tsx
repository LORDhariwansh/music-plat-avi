"use client";

import React from "react";
import { parseChordSymbol } from "@/lib/music/theory";

interface Props {
  progression: string[];
  activeBar?: number;
  onSelectBar?: (idx: number) => void;
  dark?: boolean;
}

const NOTE_Y_OFFSET: Record<string, number> = {
  C: 62, "C#": 62,
  D: 56, "D#": 56,
  E: 50,
  F: 44, "F#": 44,
  G: 38, "G#": 38,
  A: 32, "A#": 32,
  B: 26,
};

export function SheetStaffViewer({ progression, activeBar = 0, onSelectBar, dark = true }: Props) {
  const bars = progression.length > 0 ? progression.slice(0, 8) : ["G", "Em7", "Cadd9", "D"];
  const barW = 110;
  const width = 56 + bars.length * barW;
  const staffLines = [26, 38, 50, 62, 74];
  const lineCol = dark ? "#3E316A" : "#DFD5FF";
  const textCol = dark ? "#FAF7FF" : "#29243A";
  const accent = dark ? "#42D6C3" : "#7954E8";

  return (
    <div className={`w-full overflow-x-auto studio-scroll rounded-2xl border p-2.5 ${dark ? "border-[#362B5C] bg-[#141024]" : "border-[#DFD5FF] bg-white"}`}>
      <svg width={Math.max(480, width)} height={106} viewBox={`0 0 ${Math.max(480, width)} 106`} aria-label="Digital chord sheet music staff">
        {staffLines.map((y) => (
          <line key={y} x1={12} y1={y} x2={width - 12} y2={y} stroke={lineCol} strokeWidth={1.15} />
        ))}
        <text x={18} y={66} fontSize={48} fill={dark ? "#7954E8" : "#7954E8"} fontFamily="serif">𝄞</text>

        {bars.map((sym, idx) => {
          const x = 56 + idx * barW;
          const isCurrent = idx === activeBar;
          const parsed = parseChordSymbol(sym);
          const notes = parsed?.noteNames || ["C", "E", "G"];

          return (
            <g
              key={`${sym}-${idx}`}
              onClick={() => onSelectBar?.(idx)}
              style={{ cursor: onSelectBar ? "pointer" : "default" }}
            >
              {isCurrent && (
                <rect
                  x={x + 2}
                  y={10}
                  width={barW - 4}
                  height={84}
                  rx={10}
                  fill={dark ? "#7954E8" : "#F2EDFF"}
                  opacity={dark ? 0.25 : 0.9}
                />
              )}
              <line x1={x + barW} y1={26} x2={x + barW} y2={74} stroke={lineCol} strokeWidth={1.3} />
              <text
                x={x + barW / 2}
                y={19}
                textAnchor="middle"
                fill={isCurrent ? (dark ? "#FFD45C" : "#5030AD") : textCol}
                fontSize={13}
                fontWeight="800"
                fontFamily="monospace"
              >
                {sym}
              </text>
              <text x={x + 10} y={96} fill={dark ? "#8A7FB0" : "#786F8C"} fontSize={9} fontFamily="monospace">
                Bar {idx + 1}
              </text>
              {notes.slice(0, 4).map((n, ni) => {
                const cy = NOTE_Y_OFFSET[n] ?? 50;
                const cx = x + 32 + ni * 16;
                return (
                  <g key={n + ni}>
                    <ellipse cx={cx} cy={cy} rx={5.5} ry={4.2} transform={`rotate(-18 ${cx} ${cy})`} fill={isCurrent ? accent : textCol} />
                    <line x1={cx + 5} y1={cy} x2={cx + 5} y2={cy - 22} stroke={isCurrent ? accent : textCol} strokeWidth={1.3} />
                    {n.includes("#") && (
                      <text x={cx - 11} y={cy + 3.5} fontSize={10} fill={isCurrent ? accent : textCol}>♯</text>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
