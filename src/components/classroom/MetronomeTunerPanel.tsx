"use client";

import React, { useEffect, useRef, useState } from "react";
import { Microphone, Play, Stop, SpeakerHigh } from "@phosphor-icons/react";
import { playMetronomeClick, playReferenceTone } from "@/lib/music/audioSynth";
import { detectPitchAutocorrelation, type TunerReading } from "@/lib/music/audioAnalysis";

const REF_STRINGS = [
  { label: "E2", hz: 82.41 },
  { label: "A2", hz: 110.0 },
  { label: "D3", hz: 146.83 },
  { label: "G3", hz: 196.0 },
  { label: "B3", hz: 246.94 },
  { label: "E4", hz: 329.63 },
  { label: "A4", hz: 440.0 },
];

export function MetronomeTunerPanel() {
  const [bpm, setBpm] = useState(84);
  const [beatsPerBar, setBeatsPerBar] = useState(4);
  const [running, setRunning] = useState(false);
  const [currentBeat, setCurrentBeat] = useState(0);
  const tapTimes = useRef<number[]>([]);

  const [tunerActive, setTunerActive] = useState(false);
  const [reading, setReading] = useState<TunerReading | null>(null);
  const [tunerError, setTunerError] = useState("");
  const tunerCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!running) return;
    let beat = 0;
    playMetronomeClick(true);
    setCurrentBeat(1);
    const ms = Math.round(60_000 / Math.max(40, Math.min(220, bpm)));
    const id = setInterval(() => {
      beat = (beat + 1) % beatsPerBar;
      playMetronomeClick(beat === 0);
      setCurrentBeat(beat + 1);
    }, ms);
    return () => clearInterval(id);
  }, [running, bpm, beatsPerBar]);

  const handleTap = () => {
    const now = performance.now();
    const list = tapTimes.current.filter((t) => now - t < 2500);
    list.push(now);
    tapTimes.current = list;
    if (list.length >= 2) {
      const diffs = list.slice(1).map((t, i) => t - list[i]);
      const avg = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      if (avg > 200) setBpm(Math.max(40, Math.min(220, Math.round(60_000 / avg))));
    }
  };

  const toggleTuner = async () => {
    if (tunerActive) {
      tunerCleanupRef.current?.();
      tunerCleanupRef.current = null;
      setTunerActive(false);
      setReading(null);
      return;
    }
    setTunerError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      const rafState = { alive: true };

      const tick = () => {
        if (!rafState.alive) return;
        analyser.getFloatTimeDomainData(buf);
        setReading(detectPitchAutocorrelation(buf, ctx.sampleRate));
        requestAnimationFrame(tick);
      };
      tick();

      tunerCleanupRef.current = () => {
        rafState.alive = false;
        stream.getTracks().forEach((t) => t.stop());
        ctx.close().catch(() => {});
      };
      setTunerActive(true);
    } catch {
      setTunerError("Microphone access denied or unavailable. Use the reference tones below.");
    }
  };

  useEffect(() => () => { tunerCleanupRef.current?.(); }, []);

  const needlePct = reading ? Math.max(0, Math.min(100, 50 + reading.centsOff)) : 50;
  const inTune = reading && Math.abs(reading.centsOff) <= 5;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#1D1733] border border-[#362B5C] p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[11px] font-mono uppercase text-[#B7AED0]">Studio Metronome</div>
            <div className="text-3xl font-display font-extrabold font-mono text-[#FFD45C]">{bpm} <span className="text-xs text-[#B7AED0] font-normal">BPM</span></div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleTap} className="px-3 py-1.5 rounded-full bg-[#271F42] hover:bg-[#362B5C] border border-[#473A75] text-xs font-bold text-[#FAF7FF] cursor-pointer">
              Tap
            </button>
            <button
              type="button"
              onClick={() => setRunning(!running)}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                running ? "bg-[#FF7185] text-white" : "bg-[#42D6C3] text-[#142F2C]"
              }`}
            >
              {running ? <><Stop size={14} weight="fill" /> Stop</> : <><Play size={14} weight="fill" /> Start</>}
            </button>
          </div>
        </div>

        <input type="range" min={40} max={220} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} aria-label="Tempo BPM" className="w-full accent-[#7954E8]" />

        <div className="flex items-center justify-between gap-3">
          <div className="flex gap-1.5">
            {[2, 3, 4, 6].map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBeatsPerBar(b)}
                className={`px-2.5 py-1 rounded-full text-xs font-mono font-bold cursor-pointer ${
                  beatsPerBar === b ? "bg-[#7954E8] text-white" : "bg-[#271F42] text-[#B7AED0]"
                }`}
              >
                {b}/{b === 6 ? "8" : "4"}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            {Array.from({ length: beatsPerBar }).map((_, idx) => {
              const active = running && currentBeat === idx + 1;
              return (
                <span
                  key={idx}
                  className={`relative w-4 h-4 rounded-full transition-transform ${
                    active ? (idx === 0 ? "bg-[#FFD45C] scale-125" : "bg-[#42D6C3] scale-110") : "bg-[#362B5C]"
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-[#1D1733] border border-[#362B5C] p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[11px] font-mono uppercase text-[#B7AED0]">Chromatic Tuner</div>
            <div className="text-xs text-[#9C92BA] mt-0.5">Autocorrelation pitch + A4=440Hz tones</div>
          </div>
          <button
            type="button"
            onClick={toggleTuner}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
              tunerActive ? "bg-[#FF7185] text-white" : "bg-[#7954E8] hover:bg-[#6944D8] text-white"
            }`}
          >
            <Microphone size={14} /> {tunerActive ? "Stop mic" : "Start tuner"}
          </button>
        </div>

        {tunerError && <p className="text-xs text-[#FFD45C]">{tunerError}</p>}

        <div className="rounded-2xl bg-[#141024] border border-[#362B5C] p-4 text-center space-y-3">
          <div className={`text-4xl font-display font-extrabold font-mono ${inTune ? "text-[#42D6C3]" : "text-[#FAF7FF]"}`}>
            {reading ? reading.noteName : "--"}
          </div>
          <div className="text-xs font-mono text-[#B7AED0]">
            {reading ? `${reading.frequencyHz} Hz · ${reading.centsOff >= 0 ? "+" : ""}${reading.centsOff} cents` : tunerActive ? "Play a single string or note…" : "Mic paused"}
          </div>
          <div className="relative h-3 bg-[#271F42] rounded-full overflow-hidden">
            <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-[#42D6C3] -translate-x-1/2" />
            <div
              className={`absolute top-0 bottom-0 w-3.5 rounded-full -translate-x-1/2 transition-all ${inTune ? "bg-[#42D6C3]" : "bg-[#FFD45C]"}`}
              style={{ left: `${needlePct}%` }}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-mono text-[#B7AED0] uppercase flex items-center gap-1">
            <SpeakerHigh size={13} className="text-[#42D6C3]" /> Reference tones
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {REF_STRINGS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => playReferenceTone(s.hz, 1.5)}
                className="py-1.5 rounded-xl bg-[#271F42] hover:bg-[#7954E8] border border-[#362B5C] text-xs font-mono font-bold text-[#FAF7FF] cursor-pointer transition"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
