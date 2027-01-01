"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  BookmarkSimple,
  Broadcast,
  ChatCircle,
  CheckCircle,
  Clock,
  Gear,
  Guitar,
  Hand,
  List,
  Metronome,
  Microphone,
  MicrophoneSlash,
  MusicNotes,
  Notebook,
  PaperPlaneRight,
  PhoneDisconnect,
  PianoKeys,
  Record,
  Screencast,
  SpeakerHigh,
  UploadSimple,
  Users,
  VideoCamera,
  VideoCameraSlash,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { BrandMark } from "@/components/layout/SiteHeader";
import { ChordDiagram } from "@/components/music/ChordDiagram";
import { PianoKeyboard } from "@/components/music/PianoKeyboard";
import { GuitarFretboard } from "@/components/music/GuitarFretboard";
import { SheetStaffViewer } from "@/components/music/SheetStaffViewer";
import { MetronomeTunerPanel } from "@/components/classroom/MetronomeTunerPanel";
import { WhiteboardPanel, type Stroke } from "@/components/classroom/WhiteboardPanel";
import { PreJoinGreenRoom, VideoStreamTile } from "@/components/classroom/StudioVideoComponents";
import { AudioWaveform, MusicianAvatar } from "@/components/ui/MusicUI";
import { useApp } from "@/components/providers/AppProviders";
import { getDashboardHref, getNavForRole } from "@/lib/config/navigation";
import { useRoomWebRTC, type IceServerOption, type SignalEnvelope } from "@/lib/webrtc/useRoomWebRTC";
import {
  COMMON_PROGRESSION_PRESETS,
  QUICK_CHORD_PALETTE,
  detectChordFromMidiNotes,
  midiToNoteName,
  parseChordSymbol,
} from "@/lib/music/theory";
import { connectWebMidi, type MidiStatus } from "@/lib/music/midi";
import { estimateChordFromSpectrum } from "@/lib/music/audioAnalysis";
import { playChord } from "@/lib/music/audioSynth";

interface ChordEventRow {
  id: string;
  chord_symbol: string;
  root_note: string;
  quality: string;
  instrument: string;
  notes: string[];
  midiNotes?: number[];
  confidence: number;
  source: string;
  bar_number: number | null;
  timestamp_sec: number;
  is_override: number;
  created_at: string;
}

interface ParticipantRow {
  user_id: string;
  full_name: string;
  role_in_room: string;
  admission_status: string;
  hand_raised: number;
  is_muted_by_host: number;
}

interface ChatMsg {
  id: string;
  sender_name: string;
  sender_role: string;
  body: string;
  created_at: string;
}

type StudioTab = "chords" | "instruments" | "sheet" | "tools" | "people";

export default function LiveClassroomPage() {
  const params = useParams<{ roomId: string }>();
  const router = useRouter();
  const roomId = params.roomId;
  const { user, loadingAuth } = useApp();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [room, setRoom] = useState<{
    roomId: string;
    title: string;
    mode: string;
    instrument: string;
    teacherId: string;
    teacherName: string;
    status: string;
    durationMins: number;
  } | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [admissionStatus, setAdmissionStatus] = useState<string>("admitted");
  const [isMutedByHost, setIsMutedByHost] = useState(false);
  const [roleDashboardHref, setRoleDashboardHref] = useState("/student/dashboard");
  const [videoInfo, setVideoInfo] = useState<{
    provider: string;
    isExternalConfigured: boolean;
    iceServers: IceServerOption[];
    realtimeSignaling: "supabase" | "sse";
    notice?: string;
  } | null>(null);
  const [realtimeConfig, setRealtimeConfig] = useState<{ url: string; publicKey: string } | null>(null);
  const [connState, setConnState] = useState<"connecting" | "live" | "reconnecting">("connecting");

  // Pre-join green room state
  const [joinedStage, setJoinedStage] = useState(false);
  const [studioMenuOpen, setStudioMenuOpen] = useState(false);
  const [showDeviceMenu, setShowDeviceMenu] = useState(false);

  const [tab, setTab] = useState<StudioTab>("chords");
  const [elapsedSec, setElapsedSec] = useState(0);

  const [participants, setParticipants] = useState<ParticipantRow[]>([]);
  const [chords, setChords] = useState<ChordEventRow[]>([]);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [bookmarks, setBookmarks] = useState<{ id: string; label: string; timestamp_sec: number; chord_symbol: string | null }[]>([]);
  const [materials, setMaterials] = useState<{ id: string; title: string; material_type: string; storage_key: string | null; external_url: string | null }[]>([]);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [consents, setConsents] = useState<{ user_id: string; full_name: string; consented: number }[]>([]);

  const [visualInstrument, setVisualInstrument] = useState<"guitar" | "piano" | "ukulele" | "bass">("guitar");
  const [activeMidiNotes, setActiveMidiNotes] = useState<number[]>([]);
  const [midiStatus, setMidiStatus] = useState<MidiStatus>({ supported: true, connected: false, deviceNames: [] });
  const midiCleanupRef = useRef<(() => void) | null>(null);
  const [audioDetectOn, setAudioDetectOn] = useState(false);
  const audioCleanupRef = useRef<(() => void) | null>(null);
  const [audioConfidence, setAudioConfidence] = useState(0);
  const [audioLowConfMessage, setAudioLowConfMessage] = useState("");
  const lastAutoChordRef = useRef<{ sym: string; at: number }>({ sym: "", at: 0 });
  const [manualChordInput, setManualChordInput] = useState("G");
  const [progression, setProgression] = useState<string[]>(["G", "Em7", "Cadd9", "D"]);
  const [activeBar, setActiveBar] = useState(0);
  const [looping, setLooping] = useState(false);

  const [chatText, setChatText] = useState("");
  const [handRaised, setHandRaised] = useState(false);
  const [bookmarkLabel, setBookmarkLabel] = useState("");
  const [showEndModal, setShowEndModal] = useState(false);
  const [teacherEndNotes, setTeacherEndNotes] = useState("");
  const [ending, setEnding] = useState(false);
  const [matTitle, setMatTitle] = useState("");
  const [matUrl, setMatUrl] = useState("");
  const [existingSummaryId, setExistingSummaryId] = useState<string | null>(null);

  const postEvent = useCallback(async (payload: Record<string, unknown>) => {
    const res = await fetch(`/api/classroom/${encodeURIComponent(roomId)}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return res.json();
  }, [roomId]);

  const postSignalFallback = useCallback(
    (env: { type: SignalEnvelope["type"]; toUserId?: string; payload: Record<string, unknown> }) =>
      postEvent({
        type: env.type,
        toUserId: env.toUserId,
        payload: env.payload,
      }),
    [postEvent]
  );

  const rtc = useRoomWebRTC({
    roomId,
    myUserId: user?.id || null,
    myName: user?.full_name || "Participant",
    myRole: isHost ? "host" : "student",
    enabled: Boolean(room && joinedStage && admissionStatus === "admitted"),
    isMutedByHost,
    iceServers: videoInfo?.iceServers || [{ urls: ["stun:stun.l.google.com:19302"] }],
    realtimeConfig,
    postSignalFallback,
  });

  const loadRoom = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/classroom/${encodeURIComponent(roomId)}`, { cache: "no-store" });
      if (res.status === 401) {
        setError("auth");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not join classroom");
        return;
      }
      setRoom(data.room);
      setIsHost(Boolean(data.isHost));
      setAdmissionStatus(data.admissionStatus || "admitted");
      setIsMutedByHost(Boolean(data.isMutedByHost));
      setRoleDashboardHref(data.roleDashboardHref || getDashboardHref(user?.role));
      setVideoInfo(data.videoToken);
      setRealtimeConfig(data.realtimeConfig || null);
      setParticipants(data.participants || []);
      setChords(data.chords || []);
      setMessages(data.messages || []);
      setBookmarks(data.bookmarks || []);
      setMaterials(data.materials || []);
      setStrokes(data.strokes || []);
      setConsents(data.consents || []);
      setExistingSummaryId(data.existingSummary?.id || null);
      const inst = String(data.room?.instrument || "guitar").toLowerCase();
      if (inst === "piano" || inst === "ukulele" || inst === "bass" || inst === "guitar") {
        setVisualInstrument(inst);
      }
    } finally {
      setLoading(false);
    }
  }, [roomId, user?.role]);

  useEffect(() => {
    if (!loadingAuth) loadRoom();
  }, [loadingAuth, loadRoom]);

  useEffect(() => {
    if (!room || !joinedStage) return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [room, joinedStage]);

  // Real-time SSE listener for persisted room events AND signaling fallback
  useEffect(() => {
    if (!room) return;
    let es: EventSource | null = null;
    setConnState("connecting");
    es = new EventSource(`/api/classroom/${encodeURIComponent(roomId)}/stream`);
    es.onopen = () => setConnState("live");
    es.onerror = () => setConnState("reconnecting");
    es.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === "chord") setChords((p) => (p.some((c) => c.id === msg.payload.id) ? p : [...p, msg.payload]));
        else if (msg.type === "chat") setMessages((p) => (p.some((m) => m.id === msg.payload.id) ? p : [...p, msg.payload]));
        else if (msg.type === "participant" && msg.payload?.participants) {
          const list = msg.payload.participants as ParticipantRow[];
          setParticipants(list);
          const me = list.find((p) => p.user_id === user?.id);
          if (me) {
            if (me.admission_status === "admitted" && admissionStatus === "waiting") {
              setAdmissionStatus("admitted");
              loadRoom();
            } else if (me.admission_status === "removed" && !isHost) {
              setError("You were removed from this classroom by the host.");
            }
            setIsMutedByHost(Boolean(me.is_muted_by_host));
          }
        } else if (msg.type === "hand_raise") {
          setParticipants((p) =>
            p.map((x) => (x.user_id === msg.payload.userId ? { ...x, hand_raised: msg.payload.raised ? 1 : 0 } : x))
          );
        } else if (msg.type === "whiteboard") setStrokes((p) => [...p, msg.payload]);
        else if (msg.type === "whiteboard_clear") setStrokes([]);
        else if (msg.type === "bookmark") setBookmarks((p) => (p.some((b) => b.id === msg.payload.id) ? p : [...p, msg.payload]));
        else if (msg.type === "recording_consent") setConsents(msg.payload || []);
        else if (msg.type === "material") setMaterials((p) => [msg.payload, ...p]);
        else if (msg.type === "sheet_highlight") setActiveBar(Number(msg.payload?.barIndex || 0));
        else if (msg.type === "class_ended" && msg.payload?.reportUrl) setExistingSummaryId(msg.payload.summaryId || "ready");
        else if (
          ["rtc_join", "rtc_offer", "rtc_answer", "rtc_ice", "rtc_leave", "rtc_peer_state"].includes(msg.type)
        ) {
          rtc.handleIncomingSignal({
            type: msg.type,
            toUserId: msg.toUserId,
            ...(msg.payload || {}),
          } as SignalEnvelope);
        }
      } catch {
        /* keepalive */
      }
    };
    return () => {
      es?.close();
    };
  }, [admissionStatus, isHost, loadRoom, room, roomId, rtc.handleIncomingSignal, user?.id]);

  useEffect(() => {
    if (!looping || progression.length === 0) return;
    const id = setInterval(() => {
      setActiveBar((prev) => {
        const next = (prev + 1) % progression.length;
        const p = parseChordSymbol(progression[next]);
        if (p) playChord(p.midiNotes, visualInstrument === "piano" ? "piano" : "guitar");
        return next;
      });
    }, 2400);
    return () => clearInterval(id);
  }, [looping, progression, visualInstrument]);

  const emitChord = useCallback(
    async (
      symbol: string,
      source: "midi" | "audio_ai" | "manual" | "override",
      confidence: number,
      customMidi?: number[]
    ) => {
      const parsed = parseChordSymbol(symbol);
      if (!parsed) return;
      const notes = customMidi?.length ? customMidi.map(midiToNoteName) : parsed.noteNames;
      await postEvent({
        type: "chord",
        chordSymbol: parsed.symbol,
        rootNote: parsed.root,
        quality: parsed.quality,
        instrument: visualInstrument,
        notes,
        midiNotes: customMidi?.length ? customMidi : parsed.midiNotes,
        confidence,
        source,
        barNumber: activeBar + 1,
        timestampSec: elapsedSec,
        isOverride: source === "override",
      });
      if (source === "manual" || source === "override") {
        playChord(parsed.midiNotes, visualInstrument === "piano" ? "piano" : "guitar");
      }
    },
    [activeBar, elapsedSec, postEvent, visualInstrument]
  );

  const toggleMidi = async () => {
    if (midiCleanupRef.current) {
      midiCleanupRef.current();
      midiCleanupRef.current = null;
      setMidiStatus({ supported: true, connected: false, deviceNames: [] });
      return;
    }
    midiCleanupRef.current = await connectWebMidi({
      onStatus: setMidiStatus,
      onNotesChange: (midiNotes) => {
        setActiveMidiNotes(midiNotes);
        if (midiNotes.length >= 2) {
          const top = detectChordFromMidiNotes(midiNotes)[0];
          if (
            top &&
            top.confidence >= 0.65 &&
            (top.symbol !== lastAutoChordRef.current.sym || Date.now() - lastAutoChordRef.current.at > 1500)
          ) {
            lastAutoChordRef.current = { sym: top.symbol, at: Date.now() };
            emitChord(top.symbol, "midi", top.confidence, midiNotes);
          }
        }
      },
    });
  };

  const toggleAudioDetect = async () => {
    if (audioDetectOn) {
      audioCleanupRef.current?.();
      audioCleanupRef.current = null;
      setAudioDetectOn(false);
      setAudioConfidence(0);
      setAudioLowConfMessage("");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 4096;
      source.connect(analyser);
      const freqBuf = new Float32Array(analyser.frequencyBinCount);
      const state = { alive: true };
      const timer = setInterval(() => {
        if (!state.alive) return;
        analyser.getFloatFrequencyData(freqBuf);
        const res = estimateChordFromSpectrum(freqBuf, ctx.sampleRate, analyser.fftSize);
        setAudioConfidence(res.topConfidence);
        if (!res.candidate) {
          setAudioLowConfMessage("Listening… waiting for clear chord confidence (≥ 62%)");
          return;
        }
        setAudioLowConfMessage("");
        if (
          res.candidate.symbol !== lastAutoChordRef.current.sym ||
          Date.now() - lastAutoChordRef.current.at > 2200
        ) {
          lastAutoChordRef.current = { sym: res.candidate.symbol, at: Date.now() };
          emitChord(res.candidate.symbol, "audio_ai", res.candidate.confidence);
        }
      }, 650);
      audioCleanupRef.current = () => {
        state.alive = false;
        clearInterval(timer);
        stream.getTracks().forEach((t) => t.stop());
        ctx.close().catch(() => {});
      };
      setAudioDetectOn(true);
    } catch {
      setAudioLowConfMessage("Microphone needed for acoustic chord estimation.");
    }
  };

  useEffect(() => () => { midiCleanupRef.current?.(); audioCleanupRef.current?.(); }, []);

  const latestChord = chords[chords.length - 1] || null;
  const activeParsed = latestChord ? parseChordSymbol(latestChord.chord_symbol) : parseChordSymbol("G");

  const handlePianoOrFretNote = (midi: number) => {
    setActiveMidiNotes((prev) => {
      const next = [...prev.slice(-3), midi];
      const detected = detectChordFromMidiNotes(next);
      if (detected[0] && detected[0].confidence >= 0.72) emitChord(detected[0].symbol, "midi", detected[0].confidence, next);
      return next;
    });
    setTimeout(() => setActiveMidiNotes((prev) => prev.filter((n) => n !== midi)), 900);
  };

  const sendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    await postEvent({ type: "chat", body: chatText });
    setChatText("");
  };
  const addBookmark = async () => {
    if (!bookmarkLabel.trim()) return;
    await postEvent({
      type: "bookmark",
      label: bookmarkLabel.trim(),
      timestampSec: elapsedSec,
      chordSymbol: latestChord?.chord_symbol || null,
    });
    setBookmarkLabel("");
  };
  const shareMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matTitle.trim()) return;
    const res = await fetch("/api/teacher/materials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: matTitle.trim(),
        materialType: "link",
        roomId,
        externalUrl: matUrl.trim() || undefined,
      }),
    });
    if (res.ok) {
      setMatTitle("");
      setMatUrl("");
    }
  };
  const uploadPdfMaterial = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("purpose", "material");
    const up = await fetch("/api/uploads", { method: "POST", body: fd }).then((r) => r.json());
    if (up.file?.id) {
      await fetch("/api/teacher/materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: file.name,
          materialType: "pdf",
          roomId,
          storageKey: up.file.id,
          originalFilename: file.name,
        }),
      });
    }
  };
  const endLesson = async () => {
    setEnding(true);
    try {
      const res = await postEvent({
        type: "end_class",
        teacherNotes: teacherEndNotes,
        durationMins: Math.max(1, Math.round(elapsedSec / 60) || room?.durationMins || 30),
      });
      if (res.reportUrl) router.push(res.reportUrl);
    } finally {
      setEnding(false);
    }
  };

  const myConsent = consents.find((c) => c.user_id === user?.id)?.consented === 1;
  const allConsented =
    participants.length > 0 &&
    participants.every((p) => consents.some((c) => c.user_id === p.user_id && c.consented === 1));
  const formatTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

  const roleNavLinks = getNavForRole(user?.role);

  const renderStudioNavbar = () => (
    <header className="relative z-40 h-14 shrink-0 border-b border-[#362B5C] bg-gradient-to-r from-[#1D1733] via-[#221942] to-[#1D1733] px-3 sm:px-4 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={() => setStudioMenuOpen((o) => !o)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#271F42] hover:bg-[#362B5C] border border-[#473A75] text-xs font-bold text-[#FAF7FF] cursor-pointer shrink-0"
          aria-label="Toggle studio navigation menu"
          aria-expanded={studioMenuOpen}
        >
          {studioMenuOpen ? <X size={16} /> : <List size={16} />}
          <span className="hidden md:inline">Menu</span>
        </button>
        <Link href={roleDashboardHref} className="hidden sm:block shrink-0">
          <BrandMark dark />
        </Link>
        {room && (
          <>
            <span className="hidden md:block h-5 w-px bg-[#473A75]" />
            <div className="min-w-0">
              <div className="font-display text-xs sm:text-sm font-bold text-[#FAF7FF] truncate">{room.title}</div>
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#B7AED0]">
                <span className="uppercase text-[#FFD45C] font-bold">{room.mode}</span>
                <span>· {room.instrument}</span>
                <span className="hidden lg:inline">· Host: {room.teacherName}</span>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#271F42] border border-[#473A75] text-[11px] font-mono text-[#FAF7FF]">
          <Clock size={12} className="text-[#FFD45C]" /> {formatTimer(elapsedSec)}
        </span>
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border ${
            connState === "live"
              ? "bg-[#42D6C3]/15 border-[#42D6C3]/50 text-[#42D6C3]"
              : "bg-[#FFD45C]/15 border-[#FFD45C]/50 text-[#FFD45C]"
          }`}
        >
          <Broadcast size={12} className={connState === "live" ? "animate-pulse-soft" : ""} />
          {rtc.remotePeers.some((p) => p.connectionState === "connected")
            ? "WEBRTC LIVE"
            : connState === "live"
            ? "STUDIO READY"
            : "SYNCING"}
        </span>
        {existingSummaryId && (
          <Link
            href={`/classroom/${roomId}/report`}
            className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#7954E8]/25 border border-[#9B7BFF]/50 text-[#E6DCFF] text-xs font-bold"
          >
            <Notebook size={13} /> Journal
          </Link>
        )}
        {isHost ? (
          <button
            type="button"
            onClick={() => setShowEndModal(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FF7185] hover:bg-[#F15870] text-white text-xs font-bold cursor-pointer"
          >
            <PhoneDisconnect size={14} weight="fill" /> <span className="hidden sm:inline">End class</span>
          </button>
        ) : (
          <Link
            href={roleDashboardHref}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#271F42] hover:bg-[#362B5C] border border-[#473A75] text-[#FAF7FF] text-xs font-bold"
          >
            Leave
          </Link>
        )}
      </div>

      {/* Role-aware collapsible navigation drawer — never overlaps video stage */}
      {studioMenuOpen && (
        <div className="absolute left-3 top-[58px] z-50 w-64 rounded-2xl bg-[#1D1733] border border-[#473A75] shadow-2xl p-3 space-y-1">
          <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-[#42D6C3]">
            {user?.role?.replace("_", " ")} Navigation
          </div>
          {roleNavLinks.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              onClick={() => setStudioMenuOpen(false)}
              className="block px-3 py-2 rounded-xl text-xs font-bold text-[#E6DCFF] hover:bg-[#271F42] hover:text-[#42D6C3] transition"
            >
              {item.label}
            </Link>
          ))}
        </div>
      )}
    </header>
  );

  if (loadingAuth || loading) {
    return (
      <div className="min-h-[100dvh] bg-[#141024] text-[#FAF7FF] flex flex-col">
        {renderStudioNavbar()}
        <div className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <AudioWaveform bars={9} colorClass="bg-[#42D6C3]" />
            <span className="text-sm font-mono text-[#B7AED0]">Tuning up your studio…</span>
          </div>
        </div>
      </div>
    );
  }

  if (error === "auth") {
    return (
      <div className="min-h-[100dvh] bg-[#141024] text-[#FAF7FF] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <BrandMark dark />
        <h1 className="font-display text-2xl font-extrabold">Sign in to enter the virtual studio</h1>
        <p className="text-sm text-[#B7AED0] max-w-sm">Authentication secures WebRTC room tokens and real-time chord sync.</p>
        <div className="flex gap-3">
          <Link href={`/auth/login?next=/classroom/${encodeURIComponent(roomId)}`} className="px-6 py-2.5 rounded-full bg-[#7954E8] hover:bg-[#5030AD] text-white text-sm font-bold">Sign in</Link>
          <Link href="/" className="px-6 py-2.5 rounded-full border border-[#473A75] text-[#D7CEEA] text-sm font-bold">Home</Link>
        </div>
      </div>
    );
  }

  if (error || !room) {
    return (
      <div className="min-h-[100dvh] bg-[#141024] text-[#FAF7FF] flex flex-col">
        {renderStudioNavbar()}
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
          <WarningCircle size={36} className="text-[#FF7185]" />
          <h1 className="font-display text-xl font-bold">{error || "Room unavailable"}</h1>
          <Link href={roleDashboardHref} className="px-5 py-2.5 rounded-full bg-[#7954E8] text-sm font-bold">
            Return to dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (admissionStatus === "waiting" && !isHost) {
    return (
      <div className="min-h-[100dvh] bg-[#141024] text-[#FAF7FF] flex flex-col">
        {renderStudioNavbar()}
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-[#1D1733] border border-[#473A75] p-8 text-center space-y-4">
            <AudioWaveform bars={7} colorClass="bg-[#FFD45C]" className="justify-center" />
            <h1 className="font-display text-2xl font-extrabold">Waiting room</h1>
            <p className="text-sm text-[#B7AED0]">
              You&apos;re in the waiting room for <strong className="text-white">{room.title}</strong>. You&apos;ll enter automatically as soon as <strong>{room.teacherName}</strong> admits you.
            </p>
            <Link href={roleDashboardHref} className="inline-block px-5 py-2.5 rounded-full border border-[#473A75] text-xs font-bold text-[#E6DCFF]">
              Leave waiting room
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!joinedStage) {
    return (
      <div className="min-h-[100dvh] bg-[#141024] text-[#FAF7FF] flex flex-col">
        {renderStudioNavbar()}
        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <PreJoinGreenRoom
            roomTitle={room.title}
            userName={user?.full_name || "Musician"}
            roleLabel={isHost ? "Host / Teacher" : "Student"}
            videoDevices={rtc.videoDevices}
            audioInputs={rtc.audioInputs}
            audioOutputs={rtc.audioOutputs}
            selectedVideoId={rtc.selectedVideoId}
            selectedAudioId={rtc.selectedAudioId}
            selectedOutputId={rtc.selectedOutputId}
            setSelectedVideoId={rtc.setSelectedVideoId}
            setSelectedAudioId={rtc.setSelectedAudioId}
            setSelectedOutputId={rtc.setSelectedOutputId}
            leaveHref={roleDashboardHref}
            onJoin={async ({ video, audio }) => {
              if (video || audio) {
                await rtc.startMedia({
                  video,
                  audio,
                  videoDeviceId: rtc.selectedVideoId || undefined,
                  audioDeviceId: rtc.selectedAudioId || undefined,
                });
              }
              setJoinedStage(true);
            }}
          />
        </main>
      </div>
    );
  }

  const waitingParticipants = participants.filter((p) => p.admission_status === "waiting");
  const primaryRemote = rtc.remotePeers.find((p) => p.role === "host") || rtc.remotePeers[0] || null;

  return (
    <div className="min-h-[100dvh] lg:h-[100dvh] bg-[#141024] text-[#FAF7FF] flex flex-col lg:overflow-hidden">
      {renderStudioNavbar()}

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-y-auto lg:overflow-hidden">
        {/* Left: Real Multi-Participant WebRTC Video Stage */}
        <section className="lg:col-span-6 xl:col-span-7 flex flex-col border-b lg:border-b-0 lg:border-r border-[#362B5C] p-3 sm:p-4 gap-3 min-h-0">
          {videoInfo?.notice && (
            <div className="rounded-xl bg-[#1D1733] border border-[#362B5C] px-3 py-1.5 text-[11px] text-[#B7AED0] flex items-center justify-between gap-2">
              <span>
                <strong className="text-[#42D6C3]">
                  WebRTC ({rtc.signalingTransport === "supabase" ? "Supabase Realtime" : "SSE"}):
                </strong>{" "}
                {videoInfo.notice}
              </span>
            </div>
          )}

          {isMutedByHost && (
            <div className="rounded-xl bg-[#FF7185]/20 border border-[#FF7185]/50 px-3 py-1.5 text-xs text-[#FFC2CA]">
              Your microphone is muted by the teacher/host.
            </div>
          )}

          {rtc.mediaError && (
            <div className="rounded-xl bg-[#FFD45C]/15 border border-[#FFD45C]/40 px-3 py-1.5 text-xs text-[#FFE699]">
              {rtc.mediaError}
            </div>
          )}

          {/* Main Stage Tile (Remote peer when connected, else local preview) */}
          <div className="relative flex-1 min-h-[240px] flex flex-col">
            {primaryRemote ? (
              <VideoStreamTile
                name={primaryRemote.name}
                roleLabel={primaryRemote.role}
                stream={primaryRemote.stream}
                muted={false}
                camOn={primaryRemote.camOn}
                micOn={primaryRemote.micOn}
                connectionState={primaryRemote.connectionState}
                outputDeviceId={rtc.selectedOutputId}
                handRaised={participants.some((p) => p.user_id === primaryRemote.userId && p.hand_raised === 1)}
              />
            ) : (
              <VideoStreamTile
                name={user?.full_name || "You"}
                roleLabel={isHost ? "host" : "student"}
                stream={rtc.localStream}
                muted
                camOn={rtc.camOn || rtc.screenOn}
                micOn={rtc.micOn}
                isLocal
                handRaised={handRaised}
              />
            )}

            {latestChord && (
              <div className="pointer-events-none absolute top-3 left-3 rounded-2xl bg-[#141024]/92 backdrop-blur-md border border-[#9B7BFF]/60 px-3.5 py-2 flex items-center gap-3 shadow-lg">
                <div>
                  <div className="text-[9px] font-mono font-bold uppercase text-[#42D6C3]">
                    {latestChord.source === "midi" ? "MIDI" : latestChord.source === "audio_ai" ? "AUDIO AI" : "LOCKED"}
                  </div>
                  <div className="text-2xl sm:text-3xl font-display font-extrabold font-mono text-[#FFD45C] leading-none">
                    {latestChord.chord_symbol}
                  </div>
                </div>
                <div className="text-[11px] font-mono text-[#E6DCFF]">
                  <div>{(latestChord.notes || []).slice(0, 4).join(" ")}</div>
                  <div className="text-[#42D6C3] font-bold">{Math.round(latestChord.confidence * 100)}% conf</div>
                </div>
              </div>
            )}

            <div className="pointer-events-none absolute top-3 right-3 rounded-full bg-[#141024]/85 border border-[#473A75] px-3 py-1 text-[10px] font-mono font-bold flex items-center gap-1.5">
              <Record size={12} weight={allConsented ? "fill" : "regular"} className={allConsented ? "text-[#FF7185]" : "text-[#B7AED0]"} />
              {allConsented ? "All consented" : "Recording paused"}
            </div>
          </div>

          {/* Secondary / Group Participant Video Strip */}
          {(primaryRemote || rtc.remotePeers.length > 1) && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              <VideoStreamTile
                name={user?.full_name || "You"}
                roleLabel={isHost ? "host" : "student"}
                stream={rtc.localStream}
                muted
                camOn={rtc.camOn || rtc.screenOn}
                micOn={rtc.micOn}
                isLocal
                compact
                handRaised={handRaised}
              />
              {rtc.remotePeers
                .filter((p) => p.userId !== primaryRemote?.userId)
                .map((peer) => (
                  <VideoStreamTile
                    key={peer.userId}
                    name={peer.name}
                    roleLabel={peer.role}
                    stream={peer.stream}
                    muted={false}
                    camOn={peer.camOn}
                    micOn={peer.micOn}
                    connectionState={peer.connectionState}
                    outputDeviceId={rtc.selectedOutputId}
                    compact
                    handRaised={participants.some((p) => p.user_id === peer.userId && p.hand_raised === 1)}
                  />
                ))}
            </div>
          )}

          {/* Media & Host Controls Bar */}
          <div className="relative flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#1D1733] border border-[#362B5C] px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={rtc.toggleMic}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold cursor-pointer ${
                  rtc.micOn ? "bg-[#271F42] text-[#FAF7FF]" : "bg-[#FF7185]/20 border border-[#FF7185]/50 text-[#FFC2CA]"
                }`}
              >
                {rtc.micOn ? <Microphone size={15} /> : <MicrophoneSlash size={15} />} {rtc.micOn ? "Mute" : "Unmute"}
              </button>
              <button
                type="button"
                onClick={rtc.toggleCamera}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold cursor-pointer ${
                  rtc.camOn ? "bg-[#7954E8] text-white" : "bg-[#271F42] border border-[#473A75] text-[#E6DCFF]"
                }`}
              >
                {rtc.camOn ? <VideoCamera size={15} /> : <VideoCameraSlash size={15} />} {rtc.camOn ? "Stop cam" : "Start cam"}
              </button>
              <button
                type="button"
                onClick={rtc.toggleScreenShare}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold cursor-pointer ${
                  rtc.screenOn ? "bg-[#65B8F5] text-[#141024]" : "bg-[#271F42] border border-[#473A75] text-[#E6DCFF]"
                }`}
              >
                <Screencast size={15} /> Share
              </button>
              <button
                type="button"
                onClick={() => setShowDeviceMenu((v) => !v)}
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#271F42] border border-[#473A75] text-[#E6DCFF] cursor-pointer"
                title="Audio & video devices"
                aria-label="Audio and video devices"
              >
                <Gear size={15} />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = !handRaised;
                  setHandRaised(next);
                  postEvent({ type: "hand_raise", raised: next });
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold cursor-pointer ${
                  handRaised ? "bg-[#FFD45C] text-[#29243A]" : "bg-[#271F42] text-[#E6DCFF]"
                }`}
              >
                <Hand size={15} /> {handRaised ? "Raised" : "Raise hand"}
              </button>
              <button
                type="button"
                onClick={() => postEvent({ type: "recording_consent", consented: !myConsent })}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold cursor-pointer ${
                  myConsent ? "bg-[#42D6C3] text-[#142F2C]" : "bg-[#271F42] border border-[#473A75] text-[#E6DCFF]"
                }`}
              >
                <Record size={14} /> {myConsent ? "Consented" : "Consent"}
              </button>
            </div>

            {showDeviceMenu && (
              <div className="absolute left-3 bottom-14 z-40 w-72 rounded-2xl bg-[#1D1733] border border-[#473A75] p-3.5 shadow-2xl space-y-2.5 text-xs">
                <div className="flex items-center justify-between font-bold text-[#42D6C3]">
                  <span>Device settings</span>
                  <button type="button" onClick={() => setShowDeviceMenu(false)} className="cursor-pointer"><X size={14} /></button>
                </div>
                <select value={rtc.selectedVideoId} onChange={(e) => rtc.setSelectedVideoId(e.target.value)} className="w-full rounded-xl bg-[#141024] border border-[#473A75] px-2.5 py-1.5">
                  <option value="">Default camera</option>
                  {rtc.videoDevices.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>)}
                </select>
                <select value={rtc.selectedAudioId} onChange={(e) => rtc.setSelectedAudioId(e.target.value)} className="w-full rounded-xl bg-[#141024] border border-[#473A75] px-2.5 py-1.5">
                  <option value="">Default microphone</option>
                  {rtc.audioInputs.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Mic ${i + 1}`}</option>)}
                </select>
                {rtc.audioOutputs.length > 0 && (
                  <select value={rtc.selectedOutputId} onChange={(e) => rtc.setSelectedOutputId(e.target.value)} className="w-full rounded-xl bg-[#141024] border border-[#473A75] px-2.5 py-1.5">
                    <option value="">Default speaker</option>
                    {rtc.audioOutputs.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Speaker ${i + 1}`}</option>)}
                  </select>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Right: Musical Visualization Panel */}
        <aside className="lg:col-span-6 xl:col-span-5 flex flex-col min-h-0 bg-[#171229]">
          <nav className="flex border-b border-[#362B5C] bg-[#1D1733] overflow-x-auto studio-scroll shrink-0" aria-label="Studio tools">
            {([
              { id: "chords", label: "Chords", icon: Guitar },
              { id: "instruments", label: "Instruments", icon: PianoKeys },
              { id: "sheet", label: "Board", icon: MusicNotes },
              { id: "tools", label: "Tools", icon: Metronome },
              { id: "people", label: `People (${participants.length})${isHost && waitingParticipants.length > 0 ? ` · ${waitingParticipants.length} waiting` : ""}`, icon: Users },
            ] as const).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-3 text-[11px] font-bold whitespace-nowrap border-b-2 transition cursor-pointer ${
                    tab === t.id
                      ? "border-[#42D6C3] text-[#42D6C3] bg-[#42D6C3]/10"
                      : "border-transparent text-[#B7AED0] hover:text-white"
                  }`}
                >
                  <Icon size={14} className="shrink-0" /> {t.label}
                </button>
              );
            })}
          </nav>

          <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-4">
            {tab === "chords" && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={toggleMidi} className={`rounded-2xl border px-3 py-2.5 text-left text-xs transition cursor-pointer ${midiStatus.connected ? "bg-[#42D6C3]/15 border-[#42D6C3] text-[#9CF2E7]" : "bg-[#1D1733] border-[#362B5C] text-[#E6DCFF] hover:border-[#7954E8]"}`}>
                    <div className="font-bold flex items-center gap-1.5"><PianoKeys size={15} className="text-[#42D6C3]" /> {midiStatus.connected ? "MIDI Live" : "Connect MIDI"}</div>
                    <div className="text-[10px] font-mono text-[#B7AED0] mt-0.5 truncate">{midiStatus.connected ? midiStatus.deviceNames.join(", ") : midiStatus.error || "~98% note accuracy"}</div>
                  </button>
                  <button type="button" onClick={toggleAudioDetect} className={`rounded-2xl border px-3 py-2.5 text-left text-xs transition cursor-pointer ${audioDetectOn ? "bg-[#FF7185]/20 border-[#FF7185] text-[#FFC2CA]" : "bg-[#1D1733] border-[#362B5C] text-[#E6DCFF] hover:border-[#FF7185]"}`}>
                    <div className="font-bold flex items-center gap-1.5"><Microphone size={15} className="text-[#FF7185]" /> {audioDetectOn ? "Audio AI On" : "Audio Detect"}</div>
                    <div className="text-[10px] font-mono text-[#B7AED0] mt-0.5">{audioDetectOn ? `Conf: ${Math.round(audioConfidence * 100)}% (≥62%)` : "Acoustic mic fallback"}</div>
                  </button>
                </div>

                {audioLowConfMessage && <div className="rounded-xl bg-[#FFD45C]/15 border border-[#FFD45C]/40 px-3 py-2 text-xs text-[#FFE699]">{audioLowConfMessage}</div>}

                <div className="rounded-3xl bg-[#1D1733] border border-[#362B5C] p-4 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="text-[10px] font-mono uppercase text-[#B7AED0]">Active chord</div>
                      <div className="text-4xl font-display font-extrabold font-mono text-[#FFD45C] mt-0.5">{activeParsed?.symbol || "G"}</div>
                      <div className="text-xs text-[#B7AED0]">{activeParsed?.label}</div>
                      <div className="flex flex-wrap gap-1.5 mt-2.5">
                        {(activeParsed?.noteNames || []).map((n) => (
                          <span key={n} className="px-2.5 py-0.5 rounded-full bg-[#7954E8]/30 border border-[#9B7BFF]/50 text-xs font-mono font-bold text-[#FAF7FF]">{n}</span>
                        ))}
                      </div>
                    </div>
                    <div className="shrink-0">
                      {(visualInstrument === "guitar" || visualInstrument === "ukulele") ? (
                        <ChordDiagram chordSymbol={activeParsed?.symbol || "G"} instrument={visualInstrument === "ukulele" ? "ukulele" : "guitar"} dark size="sm" />
                      ) : (
                        <button type="button" onClick={() => activeParsed && playChord(activeParsed.midiNotes, "piano")} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#FF7185] text-white text-xs font-bold cursor-pointer"><SpeakerHigh size={14} weight="fill" /> Hear</button>
                      )}
                    </div>
                  </div>
                  {visualInstrument === "piano" && <PianoKeyboard activeMidiNotes={activeMidiNotes.length ? activeMidiNotes : activeParsed?.midiNotes || []} rootPitchClass={activeParsed?.rootPc ?? null} onNotePlay={handlePianoOrFretNote} />}
                </div>

                <div className="rounded-2xl bg-[#1D1733] border border-[#362B5C] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono uppercase text-[#B7AED0]">Manual Chord / Override</span>
                    <div className="flex items-center gap-1.5">
                      <input value={manualChordInput} onChange={(e) => setManualChordInput(e.target.value)} className="w-20 rounded-xl bg-[#141024] border border-[#473A75] px-2.5 py-1 text-xs font-mono text-[#FAF7FF]" placeholder="Gm7" />
                      <button type="button" onClick={() => emitChord(manualChordInput, "override", 1.0)} className="px-3 py-1 rounded-full bg-[#7954E8] hover:bg-[#5030AD] text-white text-xs font-bold cursor-pointer">Lock</button>
                    </div>
                  </div>
                  <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5">
                    {QUICK_CHORD_PALETTE.slice(0, 24).map((sym) => (
                      <button key={sym} type="button" onClick={() => emitChord(sym, "manual", 1.0)} className={`py-1.5 rounded-xl text-xs font-mono font-bold border transition cursor-pointer ${latestChord?.chord_symbol === sym ? "bg-[#42D6C3] text-[#142F2C] border-[#42D6C3]" : "bg-[#141024] border-[#362B5C] text-[#FAF7FF] hover:border-[#7954E8]"}`}>
                        {sym}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#1D1733] border border-[#362B5C] p-4 space-y-2.5">
                  <div className="text-[11px] font-mono uppercase text-[#B7AED0]">Chord progression history ({chords.length})</div>
                  {chords.length === 0 ? <p className="text-xs text-[#9C92BA]">Play via MIDI, Audio AI, or tap the manual pad.</p> : (
                    <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto studio-scroll">
                      {chords.slice(-24).map((c) => (
                        <button key={c.id} type="button" onClick={() => { const p = parseChordSymbol(c.chord_symbol); if (p) playChord(p.midiNotes, visualInstrument === "piano" ? "piano" : "guitar"); }} className="px-2.5 py-1 rounded-full bg-[#141024] border border-[#362B5C] hover:border-[#42D6C3] text-xs font-mono flex items-center gap-1.5 cursor-pointer">
                          <span className="font-bold text-[#FFD45C]">{c.chord_symbol}</span>
                          <span className="text-[9px] text-[#42D6C3] uppercase">{c.source.replace("audio_ai", "AI")}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === "instruments" && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-1.5">
                  {(["guitar", "piano", "ukulele", "bass"] as const).map((inst) => (
                    <button key={inst} type="button" onClick={() => setVisualInstrument(inst)} className={`px-3.5 py-1.5 rounded-full text-xs font-bold capitalize cursor-pointer ${visualInstrument === inst ? "bg-[#7954E8] text-white" : "bg-[#271F42] text-[#D7CEEA]"}`}>{inst}</button>
                  ))}
                </div>
                <div className="rounded-2xl bg-[#1D1733] border border-[#362B5C] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono uppercase text-[#B7AED0]">Interactive {visualInstrument} ({activeParsed?.symbol})</span>
                    <button type="button" onClick={() => activeParsed && playChord(activeParsed.midiNotes, visualInstrument === "piano" ? "piano" : "guitar")} className="text-xs font-bold text-[#42D6C3] inline-flex items-center gap-1 cursor-pointer"><SpeakerHigh size={14} weight="fill" /> Audition</button>
                  </div>
                  {visualInstrument === "piano" ? (
                    <PianoKeyboard activeMidiNotes={activeMidiNotes} activePitchClasses={activeParsed?.pitchClasses || []} rootPitchClass={activeParsed?.rootPc ?? null} onNotePlay={handlePianoOrFretNote} />
                  ) : (
                    <GuitarFretboard instrument={visualInstrument} activePitchClasses={activeParsed?.pitchClasses || []} rootPitchClass={activeParsed?.rootPc ?? null} onNotePlay={handlePianoOrFretNote} />
                  )}
                </div>
                <div className="rounded-2xl bg-[#1D1733] border border-[#362B5C] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono uppercase text-[#B7AED0]">Progression Loop</span>
                    <button type="button" onClick={() => setLooping(!looping)} className={`px-3.5 py-1 rounded-full text-xs font-bold cursor-pointer ${looping ? "bg-[#FF7185] text-white" : "bg-[#42D6C3] text-[#142F2C]"}`}>{looping ? "Stop" : "Play loop"}</button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {COMMON_PROGRESSION_PRESETS.map((pr) => (
                      <button key={pr.name} type="button" onClick={() => { setProgression([...pr.chords]); setActiveBar(0); emitChord(pr.chords[0], "manual", 1.0); }} className="px-2.5 py-1 rounded-full bg-[#271F42] hover:bg-[#362B5C] text-[11px] text-[#E6DCFF] cursor-pointer">{pr.name}</button>
                    ))}
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {progression.map((sym, i) => (
                      <button key={sym + i} type="button" onClick={() => { setActiveBar(i); emitChord(sym, "manual", 1.0); postEvent({ type: "sheet_highlight", barIndex: i }); }} className={`py-3 rounded-2xl font-mono font-extrabold border text-sm cursor-pointer ${activeBar === i ? "bg-[#7954E8]/30 border-[#42D6C3] text-[#FFD45C]" : "bg-[#141024] border-[#362B5C] text-[#FAF7FF]"}`}>{sym}</button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === "sheet" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="text-[11px] font-mono uppercase text-[#B7AED0]">Digital Chord Sheet</div>
                  <SheetStaffViewer progression={progression} activeBar={activeBar} onSelectBar={(idx) => { setActiveBar(idx); emitChord(progression[idx], "manual", 1.0); postEvent({ type: "sheet_highlight", barIndex: idx }); }} dark />
                </div>
                <div className="space-y-2">
                  <div className="text-[11px] font-mono uppercase text-[#B7AED0]">Shared Notation Whiteboard</div>
                  <WhiteboardPanel strokes={strokes} onEmitStroke={(stroke) => postEvent({ type: "whiteboard", stroke })} onClear={() => postEvent({ type: "whiteboard_clear" })} />
                </div>
                <div className="rounded-2xl bg-[#1D1733] border border-[#362B5C] p-4 space-y-2.5">
                  <div className="text-[11px] font-mono uppercase text-[#B7AED0] flex items-center gap-1.5"><BookmarkSimple size={14} className="text-[#FFD45C]" /> Bookmarks</div>
                  <div className="flex gap-2">
                    <input value={bookmarkLabel} onChange={(e) => setBookmarkLabel(e.target.value)} placeholder="Mark focus moment…" className="flex-1 rounded-xl bg-[#141024] border border-[#473A75] px-3 py-1.5 text-xs text-[#FAF7FF]" />
                    <button type="button" onClick={addBookmark} className="px-3.5 py-1.5 rounded-full bg-[#7954E8] text-white text-xs font-bold cursor-pointer">Mark</button>
                  </div>
                  {bookmarks.map((bm) => (
                    <div key={bm.id} className="text-xs flex items-center justify-between py-1 border-b border-[#362B5C] last:border-0"><span>{bm.label}</span><span className="font-mono text-[#42D6C3]">{formatTimer(bm.timestamp_sec)} {bm.chord_symbol ? `· ${bm.chord_symbol}` : ""}</span></div>
                  ))}
                </div>
                <div className="rounded-2xl bg-[#1D1733] border border-[#362B5C] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase text-[#B7AED0]">Materials</span>
                    {isHost && <label className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#271F42] text-xs font-bold text-[#42D6C3] cursor-pointer"><UploadSimple size={13} /> PDF<input type="file" accept=".pdf,.png,.jpg,.musicxml" onChange={uploadPdfMaterial} className="hidden" /></label>}
                  </div>
                  {isHost && (
                    <form onSubmit={shareMaterial} className="flex gap-2">
                      <input value={matTitle} onChange={(e) => setMatTitle(e.target.value)} placeholder="Title" className="flex-1 rounded-xl bg-[#141024] border border-[#473A75] px-2.5 py-1.5 text-xs" />
                      <input value={matUrl} onChange={(e) => setMatUrl(e.target.value)} placeholder="https://..." className="w-28 rounded-xl bg-[#141024] border border-[#473A75] px-2.5 py-1.5 text-xs" />
                      <button type="submit" className="px-3 py-1.5 rounded-full bg-[#7954E8] text-xs font-bold cursor-pointer">Add</button>
                    </form>
                  )}
                  {materials.map((m) => (
                    <div key={m.id} className="flex items-center justify-between text-xs py-1.5 border-b border-[#362B5C] last:border-0">
                      <span className="truncate">{m.title}</span>
                      {m.storage_key ? <a href={`/api/uploads/${m.storage_key}`} target="_blank" rel="noreferrer" className="text-[#42D6C3] font-bold">Download</a> : m.external_url ? <a href={m.external_url} target="_blank" rel="noreferrer" className="text-[#42D6C3] font-bold">Open</a> : null}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === "tools" && <MetronomeTunerPanel />}

            {tab === "people" && (
              <div className="space-y-4">
                {isHost && waitingParticipants.length > 0 && (
                  <div className="rounded-2xl bg-[#FFD45C]/15 border border-[#FFD45C]/50 p-4 space-y-2.5">
                    <div className="text-[11px] font-mono uppercase text-[#FFD45C] font-bold">Waiting Room ({waitingParticipants.length})</div>
                    {waitingParticipants.map((p) => (
                      <div key={p.user_id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-white">{p.full_name}</span>
                        <div className="flex gap-1.5">
                          <button type="button" onClick={() => postEvent({ type: "host_control", targetUserId: p.user_id, action: "admit" })} className="px-3 py-1 rounded-full bg-[#42D6C3] text-[#142F2C] font-bold cursor-pointer">Admit</button>
                          <button type="button" onClick={() => postEvent({ type: "host_control", targetUserId: p.user_id, action: "remove" })} className="px-3 py-1 rounded-full bg-[#FF7185] text-white font-bold cursor-pointer">Deny</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="rounded-2xl bg-[#1D1733] border border-[#362B5C] p-4 space-y-2.5">
                  <div className="text-[11px] font-mono uppercase text-[#B7AED0]">Participants ({participants.length})</div>
                  {participants.map((p) => (
                    <div key={p.user_id} className="py-2 flex items-center justify-between gap-2 text-xs border-b border-[#362B5C] last:border-0">
                      <div className="flex items-center gap-2.5">
                        <MusicianAvatar name={p.full_name} size="sm" />
                        <div>
                          <div className="font-bold text-[#FAF7FF] flex items-center gap-1">{p.full_name} {p.hand_raised === 1 && <Hand size={13} weight="fill" className="text-[#FFD45C]" />}</div>
                          <div className="text-[10px] font-mono text-[#B7AED0]">{p.role_in_room} · {p.admission_status}{p.is_muted_by_host ? " · muted" : ""}</div>
                        </div>
                      </div>
                      {isHost && p.role_in_room !== "host" && (
                        <div className="flex flex-wrap gap-1 justify-end">
                          <button type="button" onClick={() => postEvent({ type: "host_control", targetUserId: p.user_id, action: p.is_muted_by_host ? "unmute" : "mute" })} className="px-2.5 py-1 rounded-full bg-[#271F42] text-[10px] font-bold cursor-pointer">{p.is_muted_by_host ? "Unmute" : "Mute"}</button>
                          {p.hand_raised === 1 && <button type="button" onClick={() => postEvent({ type: "host_control", targetUserId: p.user_id, action: "lower_hand" })} className="px-2.5 py-1 rounded-full bg-[#FFD45C] text-[#29243A] text-[10px] font-bold cursor-pointer">Lower</button>}
                          <button type="button" onClick={() => postEvent({ type: "host_control", targetUserId: p.user_id, action: "remove" })} className="px-2.5 py-1 rounded-full bg-[#FF7185]/20 text-[#FFC2CA] text-[10px] font-bold cursor-pointer">Remove</button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl bg-[#1D1733] border border-[#362B5C] p-4 flex flex-col gap-3">
                  <div className="text-[11px] font-mono uppercase text-[#B7AED0] flex items-center gap-1.5"><ChatCircle size={14} className="text-[#65B8F5]" /> Studio Chat</div>
                  <div className="space-y-2 max-h-56 overflow-y-auto studio-scroll pr-1">
                    {messages.map((m) => (
                      <div key={m.id} className="rounded-2xl bg-[#141024] border border-[#362B5C] px-3 py-2 text-xs">
                        <div className="flex justify-between mb-0.5"><span className="font-bold text-[#42D6C3]">{m.sender_name}</span><span className="text-[10px] font-mono text-[#9C92BA] uppercase">{m.sender_role}</span></div>
                        <p className="text-[#FAF7FF]">{m.body}</p>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={sendChat} className="flex gap-2">
                    <input value={chatText} onChange={(e) => setChatText(e.target.value)} placeholder="Say something…" className="flex-1 rounded-full bg-[#141024] border border-[#473A75] px-3.5 py-2 text-xs text-[#FAF7FF]" />
                    <button type="submit" className="w-9 h-9 rounded-full bg-[#7954E8] hover:bg-[#5030AD] flex items-center justify-center text-white cursor-pointer" aria-label="Send message"><PaperPlaneRight size={15} weight="fill" /></button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {showEndModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#1D1733] border border-[#473A75] rounded-3xl max-w-md w-full p-6 space-y-4 text-[#FAF7FF] shadow-2xl">
            <h2 className="font-display text-xl font-extrabold">End class & build practice journal</h2>
            <p className="text-xs text-[#B7AED0] leading-relaxed">
              The summary includes ONLY the <strong className="text-[#FFD45C]">{chords.length} chord event(s)</strong>, notes, and bookmarks actually recorded in this session. Held for your review before sharing.
            </p>
            <textarea rows={4} value={teacherEndNotes} onChange={(e) => setTeacherEndNotes(e.target.value)} placeholder="Add encouraging feedback for your student…" className="w-full rounded-2xl bg-[#141024] border border-[#473A75] px-3.5 py-2.5 text-sm text-[#FAF7FF]" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowEndModal(false)} className="px-4 py-2 rounded-full border border-[#473A75] text-xs font-bold cursor-pointer">Cancel</button>
              <button type="button" disabled={ending} onClick={endLesson} className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#42D6C3] text-[#142F2C] text-xs font-extrabold cursor-pointer">
                <CheckCircle size={15} weight="fill" /> {ending ? "Building journal…" : "End & review journal"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
