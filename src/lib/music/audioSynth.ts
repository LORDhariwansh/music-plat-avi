"use client";

import { midiToFrequency } from "./theory";

let sharedCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!sharedCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function playMidiNote(
  midi: number,
  durationSec = 1.1,
  volume = 0.14,
  timbre: "piano" | "guitar" = "piano"
): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const freq = midiToFrequency(midi);

  const osc = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc.type = timbre === "guitar" ? "sawtooth" : "triangle";
  osc2.type = "sine";
  osc.frequency.setValueAtTime(freq, now);
  osc2.frequency.setValueAtTime(freq * (timbre === "guitar" ? 1 : 2), now);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(timbre === "guitar" ? 1800 : 2800, now);
  filter.frequency.exponentialRampToValueAtTime(520, now + durationSec);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  const mix2 = ctx.createGain();
  mix2.gain.value = timbre === "guitar" ? 0.35 : 0.22;

  osc.connect(filter);
  osc2.connect(mix2);
  mix2.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc2.start(now);
  osc.stop(now + durationSec + 0.05);
  osc2.stop(now + durationSec + 0.05);
}

export function playChord(
  midiNotes: number[],
  timbre: "piano" | "guitar" = "piano"
): void {
  midiNotes.forEach((midi, idx) => {
    const delayMs = timbre === "guitar" ? idx * 32 : idx * 8;
    setTimeout(() => playMidiNote(midi, timbre === "guitar" ? 1.6 : 1.3, 0.11, timbre), delayMs);
  });
}

export function playMetronomeClick(accent = false): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(accent ? 1200 : 840, now);
  gain.gain.setValueAtTime(accent ? 0.25 : 0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.06);
}

export function playReferenceTone(freqHz = 440, durationSec = 1.4): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freqHz, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.16, now + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.05);
}
