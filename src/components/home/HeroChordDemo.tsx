"use client";

import React, { useState } from "react";
import { SpeakerHigh, PianoKeys, Guitar, Broadcast } from "@phosphor-icons/react";
import { ChordDiagram } from "@/components/music/ChordDiagram";
import { PianoKeyboard } from "@/components/music/PianoKeyboard";
import { AudioWaveform } from "@/components/ui/MusicUI";
import { parseChordSymbol } from "@/lib/music/theory";
import { playChord } from "@/lib/music/audioSynth";

const DEMO_CHORDS = [
  { symbol: "G", source: "audio_ai", confidence: 0.96, label: "Bar 1", chip: "border-[#42D6C3] bg-[#42D6C3]/15 text-[#42D6C3]" },
  { symbol: "Em7", source: "midi", confidence: 0.98, label: "Bar 2", chip: "border-[#9B7BFF] bg-[#7954E8]/20 text-[#D9CCFF]" },
  { symbol: "Cadd9", source: "manual", confidence: 1.0, label: "Bar 3", chip: "border-[#FFD45C] bg-[#FFD45C]/15 text-[#FFD45C]" },
  { symbol: "D", source: "audio_ai", confidence: 0.94, label: "Bar 4", chip: "border-[#FF7185] bg-[#FF7185]/15 text-[#FFAAB6]" },
];

export function HeroChordDemo() {
  const [selected, setSelected] = useState(0);
  const [instrument, setInstrument] = useState<"guitar" | "piano">("guitar");
  const [playingPulse, setPlayingPulse] = useState(false);

  const current = DEMO_CHORDS[selected];
  const parsed = parseChordSymbol(current.symbol);

  const audition = (idx: number, inst = instrument) => {
    const p = parseChordSymbol(DEMO_CHORDS[idx].symbol);
    if (p) {
      playChord(p.midiNotes, inst);
      setPlayingPulse(true);
      setTimeout(() => setPlayingPulse(false), 900);
    }
  };

  const pickChord = (idx: number) => {
    setSelected(idx);
    audition(idx);
  };

  return (
    <div className="relative rounded-3xl bg-[#141024] border border-[#362B5C] shadow-2xl shadow-[#5030AD]/25 overflow-hidden text-[#FAF7FF]">
      {/* Top gradient studio strip */}
      <div className="px-4 py-3 border-b border-[#362B5C] flex items-center justify-between gap-2 bg-gradient-to-r from-[#221942] via-[#1D1733] to-[#1D203A]">
        <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#42D6C3]">
          <Broadcast size={15} className="animate-pulse-soft" />
          <span>LIVE CHORD SYNC</span>
        </div>
        <div className="flex items-center gap-1 bg-[#141024] rounded-full p-0.5 border border-[#362B5C]">
          <button
            type="button"
            onClick={() => setInstrument("guitar")}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold cursor-pointer transition ${
              instrument === "guitar"
                ? "bg-[#7954E8] text-white"
                : "text-[#B7AED0] hover:text-white"
            }`}
          >
            <Guitar size={13} />
            Guitar
          </button>
          <button
            type="button"
            onClick={() => setInstrument("piano")}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold cursor-pointer transition ${
              instrument === "piano"
                ? "bg-[#7954E8] text-white"
                : "text-[#B7AED0] hover:text-white"
            }`}
          >
            <PianoKeys size={13} />
            Piano
          </button>
        </div>
      </div>

      <div className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] uppercase tracking-wider font-mono text-[#B7AED0]">
                Detected chord
              </span>
              <AudioWaveform bars={7} colorClass={playingPulse ? "bg-[#FFD45C]" : "bg-[#42D6C3]"} active className="h-3.5" />
            </div>
            <div className="flex items-baseline gap-2.5 mt-1">
              <span className="text-4xl font-display font-extrabold font-mono tracking-tight text-[#FFD45C]">
                {parsed?.symbol || current.symbol}
              </span>
              <span className="text-sm text-[#B7AED0] font-medium">
                {parsed?.label}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-3">
              {(parsed?.noteNames || []).map((n, i) => {
                const cols = [
                  "bg-[#7954E8]/30 border-[#9B7BFF]/50 text-[#E6DCFF]",
                  "bg-[#42D6C3]/20 border-[#42D6C3]/40 text-[#9CF2E7]",
                  "bg-[#FF7185]/20 border-[#FF7185]/40 text-[#FFC2CA]",
                  "bg-[#65B8F5]/20 border-[#65B8F5]/40 text-[#BCE0FD]",
                ];
                return (
                  <span key={n} className={`px-2.5 py-0.5 rounded-full border text-xs font-mono font-bold ${cols[i % cols.length]}`}>
                    {n}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="text-[10px] font-mono text-[#B7AED0] uppercase tracking-wider">
              {current.source === "midi" ? "MIDI Input" : current.source === "audio_ai" ? "Audio AI" : "Teacher Lock"}
            </div>
            <div className="text-xl font-mono font-extrabold text-[#42D6C3] mt-0.5">
              {Math.round(current.confidence * 100)}%
            </div>
            <button
              type="button"
              onClick={() => audition(selected)}
              className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FF7185] hover:bg-[#F15870] text-white text-xs font-bold cursor-pointer active:scale-95 transition"
            >
              <SpeakerHigh size={13} weight="fill" />
              Play
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-[#1D1733] border border-[#362B5C] p-3.5 flex items-center justify-center min-h-[172px]">
          {instrument === "guitar" ? (
            <div className="flex flex-col sm:flex-row items-center gap-6">
              <ChordDiagram chordSymbol={current.symbol} instrument="guitar" dark size="md" />
              <div className="text-xs text-[#B7AED0] space-y-2 max-w-[205px]">
                <p className="text-[#FAF7FF] font-bold text-sm">See & hear every shape</p>
                <p>Tap any chord bar below to synthesize live audio and light up finger positions.</p>
                <span className="inline-block font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#42D6C3]/15 text-[#42D6C3] border border-[#42D6C3]/30">
                  Confidence gate: ≥ 62%
                </span>
              </div>
            </div>
          ) : (
            <div className="w-full space-y-2">
              <PianoKeyboard
                activeMidiNotes={parsed?.midiNotes || []}
                rootPitchClass={parsed?.rootPc ?? null}
                startMidi={48}
                octaves={2}
                dark
              />
              <p className="text-[11px] font-mono text-[#B7AED0] text-center">
                Tap any piano key to play live sound
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-4 gap-2">
          {DEMO_CHORDS.map((c, idx) => (
            <button
              key={c.symbol}
              type="button"
              onClick={() => pickChord(idx)}
              className={`py-2.5 px-2.5 rounded-2xl border text-left transition-all cursor-pointer active:scale-95 ${
                selected === idx
                  ? `${c.chip} shadow-sm`
                  : "bg-[#1D1733] border-[#362B5C] text-[#D7CEEA] hover:border-[#7954E8]"
              }`}
            >
              <div className="text-[10px] font-mono opacity-80">{c.label}</div>
              <div className="text-base font-mono font-extrabold mt-0.5">{c.symbol}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
