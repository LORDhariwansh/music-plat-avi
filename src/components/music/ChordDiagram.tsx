"use client";

import React from "react";
import { getGuitarVoicing, getUkuleleVoicing, parseChordSymbol } from "@/lib/music/theory";

interface Props {
  chordSymbol: string;
  instrument?: "guitar" | "ukulele";
  dark?: boolean;
  size?: "sm" | "md" | "lg";
}

export function ChordDiagram({
  chordSymbol,
  instrument = "guitar",
  dark = true,
  size = "md",
}: Props) {
  const parsed = parseChordSymbol(chordSymbol);
  const scale = size === "sm" ? 0.85 : size === "lg" ? 1.25 : 1;

  if (instrument === "ukulele") {
    const uke = getUkuleleVoicing(chordSymbol);
    const w = 128 * scale;
    const h = 148 * scale;
    const strGap = 24 * scale;
    const fretGap = 22 * scale;
    const x0 = 28 * scale;
    const y0 = 32 * scale;
    const stroke = dark ? "#473A75" : "#DFD5FF";
    const textCol = dark ? "#FAF7FF" : "#29243A";
    const dotCol = dark ? "#42D6C3" : "#7954E8";

    return (
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-label={`${chordSymbol} ukulele diagram`}>
        <text x={w / 2} y={16 * scale} textAnchor="middle" fill={dark ? "#FFD45C" : "#5030AD"} fontSize={14 * scale} fontWeight="800" fontFamily="monospace">
          {parsed?.symbol || chordSymbol}
        </text>
        <line x1={x0} y1={y0} x2={x0 + 3 * strGap} y2={y0} stroke={textCol} strokeWidth={3 * scale} />
        {[1, 2, 3, 4].map((f) => (
          <line key={f} x1={x0} y1={y0 + f * fretGap} x2={x0 + 3 * strGap} y2={y0 + f * fretGap} stroke={stroke} strokeWidth={1.3} />
        ))}
        {[0, 1, 2, 3].map((s) => (
          <line key={s} x1={x0 + s * strGap} y1={y0} x2={x0 + s * strGap} y2={y0 + 4 * fretGap} stroke={stroke} strokeWidth={1.4} />
        ))}
        {uke.frets.map((fret, s) => {
          const cx = x0 + s * strGap;
          if (fret === 0) {
            return <circle key={s} cx={cx} cy={y0 - 7 * scale} r={3.5 * scale} fill="none" stroke={dotCol} strokeWidth={1.8} />;
          }
          const cy = y0 + (fret - 0.5) * fretGap;
          return (
            <g key={s}>
              <circle cx={cx} cy={cy} r={7.5 * scale} fill={dotCol} />
              <text x={cx} y={cy + 3.5 * scale} textAnchor="middle" fill={dark ? "#141024" : "#FFFFFF"} fontSize={9.5 * scale} fontWeight="800">
                {uke.fingers[s] || ""}
              </text>
            </g>
          );
        })}
        {["G", "C", "E", "A"].map((lbl, i) => (
          <text key={lbl} x={x0 + i * strGap} y={y0 + 4 * fretGap + 15 * scale} textAnchor="middle" fill={dark ? "#B7AED0" : "#786F8C"} fontSize={9 * scale} fontFamily="monospace">
            {lbl}
          </text>
        ))}
      </svg>
    );
  }

  const voicing = getGuitarVoicing(chordSymbol);
  const baseFret = voicing.baseFret || 1;
  const w = 156 * scale;
  const h = 166 * scale;
  const strGap = 20 * scale;
  const fretGap = 22 * scale;
  const x0 = 30 * scale;
  const y0 = 38 * scale;
  const stroke = dark ? "#473A75" : "#DFD5FF";
  const textCol = dark ? "#FAF7FF" : "#29243A";
  const dotCol = dark ? "#42D6C3" : "#7954E8";

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-label={`${chordSymbol} guitar chord diagram`}>
      <text x={w / 2} y={16 * scale} textAnchor="middle" fill={dark ? "#FFD45C" : "#5030AD"} fontSize={14 * scale} fontWeight="800" fontFamily="monospace">
        {parsed?.symbol || chordSymbol}
      </text>
      {baseFret > 1 ? (
        <text x={x0 - 10 * scale} y={y0 + fretGap * 0.65} textAnchor="end" fill={dark ? "#B7AED0" : "#584F6E"} fontSize={10 * scale} fontWeight="700" fontFamily="monospace">
          {baseFret}fr
        </text>
      ) : (
        <line x1={x0} y1={y0} x2={x0 + 5 * strGap} y2={y0} stroke={textCol} strokeWidth={3.5 * scale} />
      )}
      {[0, 1, 2, 3, 4].map((f) => (
        <line key={f} x1={x0} y1={y0 + f * fretGap} x2={x0 + 5 * strGap} y2={y0 + f * fretGap} stroke={stroke} strokeWidth={1.25} />
      ))}
      {[0, 1, 2, 3, 4, 5].map((s) => (
        <line key={s} x1={x0 + s * strGap} y1={y0} x2={x0 + s * strGap} y2={y0 + 4 * fretGap} stroke={stroke} strokeWidth={1.1 + (5 - s) * 0.14} />
      ))}
      {voicing.barre && (
        <rect
          x={x0 + voicing.barre.fromString * strGap - 6 * scale}
          y={y0 + (voicing.barre.fret - baseFret + 0.5) * fretGap - 6.5 * scale}
          width={(voicing.barre.toString - voicing.barre.fromString) * strGap + 12 * scale}
          height={13 * scale}
          rx={6.5 * scale}
          fill={dotCol}
          opacity={0.95}
        />
      )}
      {voicing.frets.map((fret, s) => {
        const cx = x0 + s * strGap;
        if (fret === null) {
          return (
            <text key={s} x={cx} y={y0 - 6 * scale} textAnchor="middle" fill={dark ? "#FF7185" : "#E11D48"} fontSize={10 * scale} fontWeight="800">
              ×
            </text>
          );
        }
        if (fret === 0) {
          return (
            <circle key={s} cx={cx} cy={y0 - 8 * scale} r={3.5 * scale} fill="none" stroke={dark ? "#42D6C3" : "#0F9D8C"} strokeWidth={1.8} />
          );
        }
        const relFret = fret - baseFret + 1;
        if (relFret < 1 || relFret > 4) return null;
        const cy = y0 + (relFret - 0.5) * fretGap;
        return (
          <g key={s}>
            <circle cx={cx} cy={cy} r={7.2 * scale} fill={dotCol} />
            <text x={cx} y={cy + 3.2 * scale} textAnchor="middle" fill={dark ? "#141024" : "#FFFFFF"} fontSize={9 * scale} fontWeight="800">
              {voicing.fingers[s] || ""}
            </text>
          </g>
        );
      })}
      {["E", "A", "D", "G", "B", "e"].map((lbl, i) => (
        <text key={lbl + i} x={x0 + i * strGap} y={y0 + 4 * fretGap + 15 * scale} textAnchor="middle" fill={dark ? "#B7AED0" : "#786F8C"} fontSize={9 * scale} fontFamily="monospace">
          {lbl}
        </text>
      ))}
    </svg>
  );
}
