"use client";

import React from "react";
import { midiToNoteName, midiToPitchClass } from "@/lib/music/theory";
import { playMidiNote } from "@/lib/music/audioSynth";

interface Props {
  activeMidiNotes?: number[];
  activePitchClasses?: number[];
  rootPitchClass?: number | null;
  startMidi?: number;
  octaves?: number;
  dark?: boolean;
  onNotePlay?: (midi: number) => void;
}

const BLACK_OFFSETS = new Set([1, 3, 6, 8, 10]);

export function PianoKeyboard({
  activeMidiNotes = [],
  activePitchClasses = [],
  rootPitchClass = null,
  startMidi = 48,
  octaves = 2,
  dark = true,
  onNotePlay,
}: Props) {
  const endMidi = startMidi + octaves * 12;
  const activeMidiSet = new Set(activeMidiNotes);
  const activePcSet = new Set(activePitchClasses);

  const whiteKeys: number[] = [];
  for (let m = startMidi; m < endMidi; m++) {
    if (!BLACK_OFFSETS.has(midiToPitchClass(m))) whiteKeys.push(m);
  }

  const isHighlighted = (m: number) =>
    activeMidiSet.has(m) || (activeMidiNotes.length === 0 && activePcSet.has(midiToPitchClass(m)));

  const handlePress = (m: number) => {
    playMidiNote(m, 1.0, 0.14, "piano");
    onNotePlay?.(m);
  };

  return (
    <div
      className={`relative flex select-none w-full h-36 rounded-2xl overflow-hidden border shadow-inner ${
        dark ? "border-[#362B5C] bg-[#141024]" : "border-[#DFD5FF] bg-[#F2EDFF]"
      }`}
      role="group"
      aria-label="Interactive piano keyboard"
    >
      {whiteKeys.map((midi, idx) => {
        const pc = midiToPitchClass(midi);
        const lit = isHighlighted(midi);
        const isRoot = rootPitchClass !== null && pc === rootPitchClass && lit;
        const nextMidi = midi + 1;
        const hasBlackRight = nextMidi < endMidi && BLACK_OFFSETS.has(midiToPitchClass(nextMidi));
        const blackLit = hasBlackRight && isHighlighted(nextMidi);
        const blackRoot = hasBlackRight && rootPitchClass !== null && midiToPitchClass(nextMidi) === rootPitchClass && blackLit;

        return (
          <div key={midi} className="relative flex-1 h-full">
            <button
              type="button"
              onClick={() => handlePress(midi)}
              aria-label={`Piano key ${midiToNoteName(midi)}`}
              className={`w-full h-full border-r border-[#E6DCF5] flex flex-col justify-end items-center pb-2 text-[10px] font-mono transition-all cursor-pointer active:brightness-95 ${
                isRoot
                  ? "bg-gradient-to-b from-[#65B8F5] to-[#7954E8] text-white font-extrabold"
                  : lit
                  ? "bg-gradient-to-b from-[#E6FBF8] to-[#42D6C3] text-[#142F2C] font-extrabold"
                  : "bg-white hover:bg-[#FFF9F1] text-[#786F8C]"
              }`}
            >
              {idx % 7 === 0 || lit ? midiToNoteName(midi).replace(/\d/, "") : ""}
            </button>
            {hasBlackRight && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePress(nextMidi);
                }}
                aria-label={`Piano key ${midiToNoteName(nextMidi)}`}
                className={`absolute top-0 -right-[32%] z-10 w-[64%] h-[62%] rounded-b-lg border border-[#141024] flex flex-col justify-end items-center pb-1.5 text-[9px] font-mono transition-all cursor-pointer ${
                  blackRoot
                    ? "bg-gradient-to-b from-[#FFD45C] to-[#FF7185] text-[#29243A] font-extrabold"
                    : blackLit
                    ? "bg-gradient-to-b from-[#7954E8] to-[#5030AD] text-white font-extrabold"
                    : "bg-[#29243A] hover:bg-[#3A3252] text-[#B7AED0]"
                }`}
              >
                {blackLit ? midiToNoteName(nextMidi).replace(/\d/, "") : ""}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
