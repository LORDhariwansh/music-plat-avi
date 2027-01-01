"use client";

import {
  CHORD_TEMPLATES,
  NOTE_NAMES_SHARP,
  frequencyToMidiFloat,
  type DetectedChordCandidate,
} from "./theory";

export interface TunerReading {
  frequencyHz: number;
  noteName: string;
  midiNote: number;
  centsOff: number;
  rms: number;
}

/**
 * Time-domain autocorrelation pitch detector for monophonic tuning & single notes.
 */
export function detectPitchAutocorrelation(
  buffer: Float32Array,
  sampleRate: number
): TunerReading | null {
  let rms = 0;
  for (let i = 0; i < buffer.length; i++) rms += buffer[i] * buffer[i];
  rms = Math.sqrt(rms / buffer.length);
  if (rms < 0.012) return null; // Too quiet

  const size = buffer.length;
  const minLag = Math.floor(sampleRate / 1100); // ~C#6
  const maxLag = Math.floor(sampleRate / 65); // ~C2

  let bestLag = -1;
  let bestCorr = 0;
  for (let lag = minLag; lag <= Math.min(maxLag, size / 2); lag++) {
    let corr = 0;
    let energy = 0;
    for (let i = 0; i < size / 2; i++) {
      corr += buffer[i] * buffer[i + lag];
      energy += buffer[i] * buffer[i];
    }
    const norm = energy > 0 ? corr / energy : 0;
    if (norm > bestCorr) {
      bestCorr = norm;
      bestLag = lag;
    }
  }

  if (bestLag < 0 || bestCorr < 0.55) return null;
  const freq = sampleRate / bestLag;
  const midiFloat = frequencyToMidiFloat(freq);
  const midiNote = Math.round(midiFloat);
  const centsOff = Math.round((midiFloat - midiNote) * 100);
  const pc = ((midiNote % 12) + 12) % 12;
  const oct = Math.floor(midiNote / 12) - 1;
  return {
    frequencyHz: Number(freq.toFixed(1)),
    noteName: `${NOTE_NAMES_SHARP[pc]}${oct}`,
    midiNote,
    centsOff,
    rms,
  };
}

/**
 * Frequency-domain chromagram chord estimator (acoustic fallback).
 * Strictly reports confidence so callers suppress misleading low-confidence labels (<0.62).
 */
export function estimateChordFromSpectrum(
  freqData: Float32Array,
  sampleRate: number,
  fftSize: number
): { candidate: DetectedChordCandidate | null; topConfidence: number; activePitchClasses: string[] } {
  const chroma = new Array<number>(12).fill(0);
  const binHz = sampleRate / fftSize;

  let maxEnergy = 0;
  for (let bin = 2; bin < freqData.length; bin++) {
    const hz = bin * binHz;
    if (hz < 70 || hz > 2000) continue;
    const db = freqData[bin];
    if (db < -76) continue;
    const amp = Math.pow(10, db / 20);
    const midiFloat = frequencyToMidiFloat(hz);
    const pc = ((Math.round(midiFloat) % 12) + 12) % 12;
    chroma[pc] += amp;
  }

  for (let i = 0; i < 12; i++) {
    if (chroma[i] > maxEnergy) maxEnergy = chroma[i];
  }
  if (maxEnergy < 0.008) {
    return { candidate: null, topConfidence: 0, activePitchClasses: [] };
  }

  const norm = chroma.map((v) => v / maxEnergy);
  const activePitchClasses = norm
    .map((v, i) => (v >= 0.42 ? NOTE_NAMES_SHARP[i] : null))
    .filter((x): x is (typeof NOTE_NAMES_SHARP)[number] => x !== null);

  let best: DetectedChordCandidate | null = null;
  let bestScore = 0;

  for (let root = 0; root < 12; root++) {
    for (const tpl of CHORD_TEMPLATES.slice(0, 7)) {
      const target = new Array<number>(12).fill(0);
      tpl.intervals.forEach((iv, idx) => {
        target[(root + iv) % 12] = idx === 0 ? 1.0 : 0.85;
      });
      let dot = 0;
      let magA = 0;
      let magB = 0;
      for (let i = 0; i < 12; i++) {
        dot += norm[i] * target[i];
        magA += norm[i] * norm[i];
        magB += target[i] * target[i];
      }
      const cosine = dot / (Math.sqrt(magA) * Math.sqrt(magB) || 1);
      if (cosine > bestScore) {
        bestScore = cosine;
        const rootName = NOTE_NAMES_SHARP[root];
        best = {
          symbol: `${rootName}${tpl.suffix}`,
          root: rootName,
          quality: tpl.quality,
          confidence: Number(Math.min(0.95, cosine).toFixed(3)),
          matchedNotes: tpl.intervals.map((iv) => `${NOTE_NAMES_SHARP[(root + iv) % 12]}3`),
          allMidiNotes: tpl.intervals.map((iv) => 48 + ((root + iv) % 12)),
        };
      }
    }
  }

  const conf = Number(Math.min(0.95, bestScore).toFixed(3));
  return {
    candidate: conf >= 0.62 ? best : null,
    topConfidence: conf,
    activePitchClasses,
  };
}
