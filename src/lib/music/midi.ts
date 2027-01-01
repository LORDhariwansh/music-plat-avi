"use client";

export interface MidiStatus {
  supported: boolean;
  connected: boolean;
  deviceNames: string[];
  error?: string;
}

export interface MidiMessageCallback {
  onNotesChange: (activeMidiNotes: number[], lastEvent?: { note: number; velocity: number; isOn: boolean }) => void;
  onStatus: (status: MidiStatus) => void;
}

export async function connectWebMidi(callbacks: MidiMessageCallback): Promise<() => void> {
  if (typeof navigator === "undefined" || !("requestMIDIAccess" in navigator)) {
    callbacks.onStatus({
      supported: false,
      connected: false,
      deviceNames: [],
      error: "Web MIDI API is not available in this browser (use Chrome, Edge, or Opera, or try the virtual keyboard).",
    });
    return () => {};
  }

  const activeNotes = new Set<number>();
  let access: MIDIAccess | null = null;

  try {
    access = await navigator.requestMIDIAccess({ sysex: false });
  } catch (err) {
    callbacks.onStatus({
      supported: true,
      connected: false,
      deviceNames: [],
      error: err instanceof Error ? err.message : "MIDI permission denied.",
    });
    return () => {};
  }

  const handleMidiMessage = (event: MIDIMessageEvent) => {
    const data = event.data;
    if (!data || data.length < 3) return;
    const status = data[0] & 0xf0;
    const note = data[1];
    const velocity = data[2];

    if (status === 0x90 && velocity > 0) {
      activeNotes.add(note);
      callbacks.onNotesChange(Array.from(activeNotes).sort((a, b) => a - b), {
        note,
        velocity,
        isOn: true,
      });
    } else if (status === 0x80 || (status === 0x90 && velocity === 0)) {
      activeNotes.delete(note);
      callbacks.onNotesChange(Array.from(activeNotes).sort((a, b) => a - b), {
        note,
        velocity,
        isOn: false,
      });
    }
  };

  const bindInputs = () => {
    if (!access) return;
    const names: string[] = [];
    access.inputs.forEach((input) => {
      names.push(input.name || "MIDI Device");
      input.onmidimessage = handleMidiMessage;
    });
    callbacks.onStatus({
      supported: true,
      connected: names.length > 0,
      deviceNames: names,
    });
  };

  bindInputs();
  access.onstatechange = bindInputs;

  return () => {
    if (access) {
      access.inputs.forEach((input) => {
        input.onmidimessage = null;
      });
      access.onstatechange = null;
    }
  };
}
