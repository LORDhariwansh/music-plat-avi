"use client";

import React from "react";
import {
  BASS_OPEN_MIDI,
  GUITAR_OPEN_MIDI,
  NOTE_NAMES_SHARP,
  UKULELE_OPEN_MIDI,
  midiToPitchClass,
} from "@/lib/music/theory";
import { playMidiNote } from "@/lib/music/audioSynth";

interface Props {
  instrument?: "guitar" | "ukulele" | "bass";
  activePitchClasses?: number[];
  rootPitchClass?: number | null;
  frets?: number;
  dark?: boolean;
  onNotePlay?: (midi: number) => void;
}

export function GuitarFretboard({
  instrument = "guitar",
  activePitchClasses = [],
  rootPitchClass = null,
  frets = 12,
  dark = true,
  onNotePlay,
}: Props) {
  const openStrings =
    instrument === "ukulele"
      ? [...UKULELE_OPEN_MIDI].reverse()
      : instrument === "bass"
      ? [...BASS_OPEN_MIDI].reverse()
      : [...GUITAR_OPEN_MIDI].reverse();

  const stringLabels =
    instrument === "ukulele"
      ? ["A", "E", "C", "G"]
      : instrument === "bass"
      ? ["G", "D", "A", "E"]
      : ["e", "B", "G", "D", "A", "E"];

  const pcSet = new Set(activePitchClasses);
  const inlays = new Set([3, 5, 7, 9, 12]);

  return (
    <div
      className={`w-full overflow-x-auto studio-scroll rounded-2xl border p-2.5 ${
        dark ? "border-[#362B5C] bg-[#141024]" : "border-[#DFD5FF] bg-[#FFF9F1]"
      }`}
    >
      <div className="w-full min-w-[380px]">
        <div className="grid gap-0" style={{ gridTemplateColumns: `24px repeat(${frets + 1}, minmax(0, 1fr))` }}>
          <div />
          {Array.from({ length: frets + 1 }).map((_, f) => (
            <div
              key={f}
              className={`text-center text-[10px] font-mono pb-1 ${
                inlays.has(f)
                  ? dark ? "text-[#FFD45C] font-bold" : "text-[#7954E8] font-bold"
                  : dark ? "text-[#8A7FB0]" : "text-[#786F8C]"
              }`}
            >
              {f}
            </div>
          ))}

          {openStrings.map((openMidi, sIdx) => (
            <React.Fragment key={sIdx}>
              <div className={`flex items-center justify-center text-xs font-mono font-bold ${dark ? "text-[#B7AED0]" : "text-[#584F6E]"}`}>
                {stringLabels[sIdx]}
              </div>
              {Array.from({ length: frets + 1 }).map((_, fret) => {
                const midi = openMidi + fret;
                const pc = midiToPitchClass(midi);
                const note = NOTE_NAMES_SHARP[pc];
                const active = pcSet.has(pc);
                const isRoot = rootPitchClass !== null && pc === rootPitchClass;

                return (
                  <button
                    key={fret}
                    type="button"
                    onClick={() => {
                      playMidiNote(midi, 1.3, 0.13, "guitar");
                      onNotePlay?.(midi);
                    }}
                    className={`relative h-7 flex items-center justify-center cursor-pointer transition-colors ${
                      fret === 0
                        ? dark ? "border-r-2 border-[#FFD45C]/80" : "border-r-2 border-[#5030AD]"
                        : dark ? "border-r border-[#362B5C]" : "border-r border-[#DFD5FF]"
                    } ${dark ? "hover:bg-[#271F42]" : "hover:bg-[#F2EDFF]"}`}
                    title={`${note} (string ${stringLabels[sIdx]}, fret ${fret})`}
                  >
                    <span
                      className={`absolute inset-x-0 top-1/2 -translate-y-1/2 ${dark ? "bg-[#65B8F5]/35" : "bg-[#B8A9DC]"}`}
                      style={{ height: `${1 + sIdx * 0.25}px` }}
                    />
                    {active && (
                      <span
                        className={`relative z-10 w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-mono font-extrabold shadow-sm transition-transform hover:scale-110 ${
                          isRoot
                            ? "bg-[#FFD45C] text-[#29243A] ring-2 ring-[#FFD45C]/40"
                            : dark
                            ? "bg-gradient-to-br from-[#7954E8] to-[#42D6C3] text-white"
                            : "bg-[#7954E8] text-white"
                        }`}
                      >
                        {note}
                      </span>
                    )}
                  </button>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}
