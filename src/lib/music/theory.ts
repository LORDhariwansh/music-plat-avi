export const NOTE_NAMES_SHARP = [
  "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B",
] as const;

export const ENHARMONIC_MAP: Record<string, string> = {
  Db: "C#",
  Eb: "D#",
  Gb: "F#",
  Ab: "G#",
  Bb: "A#",
};

export interface ChordTemplate {
  quality: string;
  suffix: string;
  intervals: number[];
  label: string;
}

export const CHORD_TEMPLATES: ChordTemplate[] = [
  { quality: "maj", suffix: "", intervals: [0, 4, 7], label: "Major" },
  { quality: "min", suffix: "m", intervals: [0, 3, 7], label: "Minor" },
  { quality: "7", suffix: "7", intervals: [0, 4, 7, 10], label: "Dominant 7th" },
  { quality: "maj7", suffix: "maj7", intervals: [0, 4, 7, 11], label: "Major 7th" },
  { quality: "min7", suffix: "m7", intervals: [0, 3, 7, 10], label: "Minor 7th" },
  { quality: "sus4", suffix: "sus4", intervals: [0, 5, 7], label: "Suspended 4th" },
  { quality: "sus2", suffix: "sus2", intervals: [0, 2, 7], label: "Suspended 2nd" },
  { quality: "add9", suffix: "add9", intervals: [0, 2, 4, 7], label: "Add 9" },
  { quality: "dim", suffix: "dim", intervals: [0, 3, 6], label: "Diminished" },
  { quality: "aug", suffix: "aug", intervals: [0, 4, 8], label: "Augmented" },
  { quality: "6", suffix: "6", intervals: [0, 4, 7, 9], label: "Major 6th" },
  { quality: "m6", suffix: "m6", intervals: [0, 3, 7, 9], label: "Minor 6th" },
  { quality: "9", suffix: "9", intervals: [0, 2, 4, 7, 10], label: "Dominant 9th" },
  { quality: "5", suffix: "5", intervals: [0, 7], label: "Power Chord" },
];

export interface GuitarVoicing {
  frets: (number | null)[]; // 6 strings: E2 A2 D3 G3 B3 E4 (null = muted, 0 = open)
  fingers: (number | null)[]; // 0 = open, 1-4 = finger
  baseFret?: number;
  barre?: { fret: number; fromString: number; toString: number };
}

export interface UkuleleVoicing {
  frets: number[]; // G4 C4 E4 A4
  fingers: number[];
}

// Curated authentic fingerings for guitar (open & common barre shapes)
export const GUITAR_VOICINGS: Record<string, GuitarVoicing> = {
  C: { frets: [null, 3, 2, 0, 1, 0], fingers: [null, 3, 2, 0, 1, 0] },
  Cm: { frets: [null, 3, 5, 5, 4, 3], fingers: [null, 1, 3, 4, 2, 1], baseFret: 3, barre: { fret: 3, fromString: 1, toString: 5 } },
  C7: { frets: [null, 3, 2, 3, 1, 0], fingers: [null, 3, 2, 4, 1, 0] },
  Cmaj7: { frets: [null, 3, 2, 0, 0, 0], fingers: [null, 3, 2, 0, 0, 0] },
  Cadd9: { frets: [null, 3, 2, 0, 3, 3], fingers: [null, 2, 1, 0, 3, 4] },
  D: { frets: [null, null, 0, 2, 3, 2], fingers: [null, null, 0, 1, 3, 2] },
  Dm: { frets: [null, null, 0, 2, 3, 1], fingers: [null, null, 0, 2, 3, 1] },
  D7: { frets: [null, null, 0, 2, 1, 2], fingers: [null, null, 0, 2, 1, 3] },
  Dmaj7: { frets: [null, null, 0, 2, 2, 2], fingers: [null, null, 0, 1, 1, 1] },
  Dm7: { frets: [null, null, 0, 2, 1, 1], fingers: [null, null, 0, 2, 1, 1] },
  Dsus4: { frets: [null, null, 0, 2, 3, 3], fingers: [null, null, 0, 1, 3, 4] },
  Dsus2: { frets: [null, null, 0, 2, 3, 0], fingers: [null, null, 0, 1, 3, 0] },
  E: { frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0] },
  Em: { frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0] },
  E7: { frets: [0, 2, 0, 1, 0, 0], fingers: [0, 2, 0, 1, 0, 0] },
  Em7: { frets: [0, 2, 2, 0, 3, 3], fingers: [0, 1, 2, 0, 3, 4] },
  Emaj7: { frets: [0, 2, 1, 1, 0, 0], fingers: [0, 3, 1, 2, 0, 0] },
  F: { frets: [1, 3, 3, 2, 1, 1], fingers: [1, 3, 4, 2, 1, 1], baseFret: 1, barre: { fret: 1, fromString: 0, toString: 5 } },
  Fm: { frets: [1, 3, 3, 1, 1, 1], fingers: [1, 3, 4, 1, 1, 1], baseFret: 1, barre: { fret: 1, fromString: 0, toString: 5 } },
  Fmaj7: { frets: [null, null, 3, 2, 1, 0], fingers: [null, null, 3, 2, 1, 0] },
  G: { frets: [3, 2, 0, 0, 3, 3], fingers: [2, 1, 0, 0, 3, 4] },
  Gm: { frets: [3, 5, 5, 3, 3, 3], fingers: [1, 3, 4, 1, 1, 1], baseFret: 3, barre: { fret: 3, fromString: 0, toString: 5 } },
  G7: { frets: [3, 2, 0, 0, 0, 1], fingers: [3, 2, 0, 0, 0, 1] },
  Gmaj7: { frets: [3, 2, 0, 0, 0, 2], fingers: [2, 1, 0, 0, 0, 3] },
  Gm7: { frets: [3, 5, 3, 3, 3, 3], fingers: [1, 3, 1, 1, 1, 1], baseFret: 3, barre: { fret: 3, fromString: 0, toString: 5 } },
  Gsus4: { frets: [3, 3, 0, 0, 1, 3], fingers: [2, 3, 0, 0, 1, 4] },
  A: { frets: [null, 0, 2, 2, 2, 0], fingers: [null, 0, 1, 2, 3, 0] },
  Am: { frets: [null, 0, 2, 2, 1, 0], fingers: [null, 0, 2, 3, 1, 0] },
  A7: { frets: [null, 0, 2, 0, 2, 0], fingers: [null, 0, 1, 0, 2, 0] },
  Am7: { frets: [null, 0, 2, 0, 1, 0], fingers: [null, 0, 2, 0, 1, 0] },
  Amaj7: { frets: [null, 0, 2, 1, 2, 0], fingers: [null, 0, 2, 1, 3, 0] },
  Asus4: { frets: [null, 0, 2, 2, 3, 0], fingers: [null, 0, 1, 2, 3, 0] },
  Asus2: { frets: [null, 0, 2, 2, 0, 0], fingers: [null, 0, 1, 2, 0, 0] },
  B: { frets: [null, 2, 4, 4, 4, 2], fingers: [null, 1, 2, 3, 4, 1], baseFret: 2, barre: { fret: 2, fromString: 1, toString: 5 } },
  Bm: { frets: [null, 2, 4, 4, 3, 2], fingers: [null, 1, 3, 4, 2, 1], baseFret: 2, barre: { fret: 2, fromString: 1, toString: 5 } },
  B7: { frets: [null, 2, 1, 2, 0, 2], fingers: [null, 2, 1, 3, 0, 4] },
  Bm7: { frets: [null, 2, 4, 2, 3, 2], fingers: [null, 1, 3, 1, 2, 1], baseFret: 2, barre: { fret: 2, fromString: 1, toString: 5 } },
  "F#m": { frets: [2, 4, 4, 2, 2, 2], fingers: [1, 3, 4, 1, 1, 1], baseFret: 2, barre: { fret: 2, fromString: 0, toString: 5 } },
  "C#m": { frets: [null, 4, 6, 6, 5, 4], fingers: [null, 1, 3, 4, 2, 1], baseFret: 4, barre: { fret: 4, fromString: 1, toString: 5 } },
};

export const UKULELE_VOICINGS: Record<string, UkuleleVoicing> = {
  C: { frets: [0, 0, 0, 3], fingers: [0, 0, 0, 3] },
  G: { frets: [0, 2, 3, 2], fingers: [0, 1, 3, 2] },
  F: { frets: [2, 0, 1, 0], fingers: [2, 0, 1, 0] },
  Am: { frets: [2, 0, 0, 0], fingers: [2, 0, 0, 0] },
  D: { frets: [2, 2, 2, 0], fingers: [1, 2, 3, 0] },
  Dm: { frets: [2, 2, 1, 0], fingers: [2, 3, 1, 0] },
  Em: { frets: [0, 4, 3, 2], fingers: [0, 3, 2, 1] },
  A: { frets: [2, 1, 0, 0], fingers: [2, 1, 0, 0] },
  E7: { frets: [1, 2, 0, 2], fingers: [1, 2, 0, 3] },
  G7: { frets: [0, 2, 1, 2], fingers: [0, 2, 1, 3] },
  Cmaj7: { frets: [0, 0, 0, 2], fingers: [0, 0, 0, 2] },
  Fmaj7: { frets: [2, 4, 1, 3], fingers: [2, 4, 1, 3] },
};

export const GUITAR_OPEN_MIDI = [40, 45, 50, 55, 59, 64]; // E2 A2 D3 G3 B3 E4
export const UKULELE_OPEN_MIDI = [67, 60, 64, 69]; // G4 C4 E4 A4
export const BASS_OPEN_MIDI = [28, 33, 38, 43]; // E1 A1 D2 G2

export function midiToNoteName(midi: number): string {
  const pc = ((midi % 12) + 12) % 12;
  const oct = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES_SHARP[pc]}${oct}`;
}

export function midiToPitchClass(midi: number): number {
  return ((midi % 12) + 12) % 12;
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function frequencyToMidiFloat(freqHz: number): number {
  return 69 + 12 * Math.log2(freqHz / 440);
}

export function noteNameToPitchClass(note: string): number {
  const m = note.trim().match(/^([A-Ga-g][#b]?)/);
  if (!m) return 0;
  const raw = m[1][0].toUpperCase() + (m[1][1] || "");
  const canonical = ENHARMONIC_MAP[raw] || raw;
  const idx = NOTE_NAMES_SHARP.indexOf(canonical as (typeof NOTE_NAMES_SHARP)[number]);
  return idx >= 0 ? idx : 0;
}

export interface ParsedChord {
  symbol: string;
  root: string;
  rootPc: number;
  quality: string;
  label: string;
  pitchClasses: number[];
  noteNames: string[];
  midiNotes: number[];
}

export function parseChordSymbol(symbol: string): ParsedChord | null {
  const cleaned = symbol.trim().replace(/\s+/g, "");
  const match = cleaned.match(/^([A-G][#b]?)(.*)$/);
  if (!match) return null;
  const rootRaw = match[1];
  const root = ENHARMONIC_MAP[rootRaw] || rootRaw;
  const suffix = match[2];
  const rootPc = noteNameToPitchClass(root);

  const normalizedSuffix = suffix === "min" ? "m" : suffix === "M7" ? "maj7" : suffix === "maj" ? "" : suffix;
  const tpl =
    CHORD_TEMPLATES.find((t) => t.suffix === normalizedSuffix) ||
    CHORD_TEMPLATES[0];

  const pitchClasses = tpl.intervals.map((i) => (rootPc + i) % 12);
  const noteNames = pitchClasses.map((pc) => NOTE_NAMES_SHARP[pc]);
  const baseMidi = 48 + rootPc; // C3..B3 range
  const midiNotes = tpl.intervals.map((i) => baseMidi + i);

  return {
    symbol: `${root}${tpl.suffix}`,
    root,
    rootPc,
    quality: tpl.quality,
    label: `${root} ${tpl.label}`,
    pitchClasses,
    noteNames,
    midiNotes,
  };
}

export function getGuitarVoicing(symbol: string): GuitarVoicing {
  const parsed = parseChordSymbol(symbol);
  if (!parsed) return GUITAR_VOICINGS.G;
  if (GUITAR_VOICINGS[parsed.symbol]) return GUITAR_VOICINGS[parsed.symbol];

  // Dynamic algorithmic voicing fallback for uncommon chords (finds playable tones on frets 0..4)
  const pcs = new Set(parsed.pitchClasses);
  const frets: (number | null)[] = [];
  const fingers: (number | null)[] = [];
  for (let s = 0; s < 6; s++) {
    const open = GUITAR_OPEN_MIDI[s];
    let picked: number | null = null;
    for (let f = 0; f <= 4; f++) {
      if (pcs.has(midiToPitchClass(open + f))) {
        picked = f;
        break;
      }
    }
    frets.push(picked);
    fingers.push(picked === 0 ? 0 : picked !== null ? Math.min(4, picked) : null);
  }
  return { frets, fingers };
}

export function getUkuleleVoicing(symbol: string): UkuleleVoicing {
  const parsed = parseChordSymbol(symbol);
  if (!parsed) return UKULELE_VOICINGS.C;
  if (UKULELE_VOICINGS[parsed.symbol]) return UKULELE_VOICINGS[parsed.symbol];
  const pcs = new Set(parsed.pitchClasses);
  const frets = UKULELE_OPEN_MIDI.map((open) => {
    for (let f = 0; f <= 5; f++) {
      if (pcs.has(midiToPitchClass(open + f))) return f;
    }
    return 0;
  });
  return { frets, fingers: frets.map((f) => (f === 0 ? 0 : Math.min(4, f))) };
}

export interface DetectedChordCandidate {
  symbol: string;
  root: string;
  quality: string;
  confidence: number; // 0..1
  matchedNotes: string[];
  allMidiNotes: number[];
}

export function detectChordFromMidiNotes(
  midiNotes: number[]
): DetectedChordCandidate[] {
  const uniqueMidi = Array.from(new Set(midiNotes)).sort((a, b) => a - b);
  if (uniqueMidi.length < 2) return [];

  const bassPc = midiToPitchClass(uniqueMidi[0]);
  const pitchClasses = Array.from(new Set(uniqueMidi.map(midiToPitchClass)));
  const pcSet = new Set(pitchClasses);

  const candidates: DetectedChordCandidate[] = [];

  for (let rootPc = 0; rootPc < 12; rootPc++) {
    for (const tpl of CHORD_TEMPLATES) {
      if (uniqueMidi.length === 2 && tpl.quality !== "5") continue;
      const expected = tpl.intervals.map((i) => (rootPc + i) % 12);
      const matched = expected.filter((pc) => pcSet.has(pc));
      if (matched.length < Math.min(2, expected.length)) continue;

      const recall = matched.length / expected.length;
      const precision = matched.length / pitchClasses.length;
      let score = recall * 0.62 + precision * 0.33;

      // Favor root-position bass match
      if (bassPc === rootPc) score += 0.1;
      // Slight preference for triads over overly complex extensions when notes match equally
      if (tpl.intervals.length === 3 && recall === 1 && precision === 1) score += 0.04;
      // Penalize missing root or third
      if (!pcSet.has(rootPc)) score -= 0.25;
      if (tpl.intervals.length >= 3 && !pcSet.has((rootPc + tpl.intervals[1]) % 12)) {
        score -= 0.2;
      }

      const confidence = Math.max(0, Math.min(0.99, Number(score.toFixed(3))));
      if (confidence >= 0.45) {
        const root = NOTE_NAMES_SHARP[rootPc];
        candidates.push({
          symbol: `${root}${tpl.suffix}`,
          root,
          quality: tpl.quality,
          confidence,
          matchedNotes: uniqueMidi.map(midiToNoteName),
          allMidiNotes: uniqueMidi,
        });
      }
    }
  }

  return candidates.sort((a, b) => b.confidence - a.confidence).slice(0, 5);
}

export const COMMON_PROGRESSION_PRESETS = [
  { name: "Pop / Acoustic (G)", chords: ["G", "D", "Em", "C"] },
  { name: "Anchor Campfire (G)", chords: ["G", "Em7", "Cadd9", "D"] },
  { name: "Classic Ballad (C)", chords: ["C", "Am", "F", "G"] },
  { name: "Jazz ii–V–I (F)", chords: ["Gm7", "C7", "Fmaj7", "Dm7"] },
  { name: "Blues Turnaround (A)", chords: ["A7", "D7", "E7", "A7"] },
  { name: "Bossa Nova (C)", chords: ["Cmaj7", "Dm7", "G7", "Cmaj7"] },
] as const;

export const QUICK_CHORD_PALETTE = [
  "C", "Cm", "C7", "Cmaj7", "Cadd9",
  "D", "Dm", "D7", "Dmaj7", "Dm7", "Dsus4",
  "E", "Em", "E7", "Em7",
  "F", "Fm", "Fmaj7", "F#m",
  "G", "Gm", "G7", "Gmaj7", "Gm7",
  "A", "Am", "A7", "Am7", "Asus4", "Asus2",
  "B", "Bm", "B7", "Bm7",
] as const;

export const KEY_SIGNATURE_LABELS: Record<string, string> = {
  C: "C Major (0♯/♭)",
  G: "G Major (1♯: F♯)",
  D: "D Major (2♯: F♯, C♯)",
  A: "A Major (3♯)",
  F: "F Major (1♭: B♭)",
  Em: "E Minor (1♯: F♯)",
  Am: "A Minor (0♯/♭)",
};
