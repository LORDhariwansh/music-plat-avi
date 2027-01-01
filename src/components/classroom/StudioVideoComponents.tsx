"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Microphone,
  MicrophoneSlash,
  VideoCamera,
  VideoCameraSlash,
  WifiHigh,
  WarningCircle,
} from "@phosphor-icons/react";
import { MusicianAvatar } from "@/components/ui/MusicUI";

export function VideoStreamTile({
  name,
  roleLabel,
  stream,
  muted,
  camOn,
  micOn,
  connectionState,
  outputDeviceId,
  handRaised,
  isLocal,
  compact,
}: {
  name: string;
  roleLabel: string;
  stream: MediaStream | null;
  muted: boolean;
  camOn: boolean;
  micOn: boolean;
  connectionState?: string;
  outputDeviceId?: string;
  handRaised?: boolean;
  isLocal?: boolean;
  compact?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (stream) {
      el.play().catch(() => {});
    }
    if (outputDeviceId && "setSinkId" in el && typeof (el as HTMLVideoElement & { setSinkId?: (id: string) => Promise<void> }).setSinkId === "function") {
      (el as HTMLVideoElement & { setSinkId: (id: string) => Promise<void> })
        .setSinkId(outputDeviceId)
        .catch(() => {});
    }
  }, [stream, camOn, outputDeviceId]);

  const hasLiveVideo = Boolean(
    stream && stream.getVideoTracks().some((t) => t.readyState === "live" && t.enabled)
  );
  const showVideo = camOn && hasLiveVideo;

  const statusTone =
    connectionState === "connected"
      ? "bg-[#42D6C3]"
      : connectionState === "failed"
      ? "bg-[#FF7185]"
      : "bg-[#FFD45C]";

  return (
    <div
      className={`relative rounded-2xl bg-gradient-to-br from-[#1D1733] via-[#221942] to-[#141024] border overflow-hidden flex items-center justify-center ${
        handRaised ? "border-[#FFD45C] ring-2 ring-[#FFD45C]/40" : "border-[#362B5C]"
      } ${compact ? "aspect-video min-h-[112px]" : "w-full h-full min-h-[220px]"}`}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        className={`w-full h-full object-cover ${isLocal ? "scale-x-[-1]" : ""} ${showVideo ? "opacity-100" : "opacity-0 absolute inset-0 pointer-events-none"}`}
      />

      {!showVideo && (
        <div className="flex flex-col items-center justify-center gap-2 p-4 text-center">
          <MusicianAvatar name={name} size={compact ? "sm" : "lg"} />
          <div className={`font-display font-bold text-[#FAF7FF] truncate max-w-full ${compact ? "text-xs" : "text-base"}`}>
            {name} {isLocal ? "(You)" : ""}
          </div>
          {!compact && (
            <div className="text-[11px] text-[#B7AED0]">
              Camera paused · audio & chord sync ready
            </div>
          )}
        </div>
      )}

      {/* Subtle corner badge */}
      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#141024]/85 backdrop-blur-sm border border-[#473A75] px-2.5 py-1 text-[10px] font-bold text-[#FAF7FF] truncate">
          {!isLocal && connectionState && (
            <span className={`w-1.5 h-1.5 rounded-full ${statusTone}`} title={`WebRTC: ${connectionState}`} />
          )}
          <span className="truncate">{name}{isLocal ? " (You)" : ""}</span>
          <span className="text-[#B7AED0] uppercase font-mono">· {roleLabel}</span>
        </span>

        <span className="inline-flex items-center gap-1 rounded-full bg-[#141024]/85 border border-[#473A75] px-2 py-1 text-[10px]">
          {micOn ? (
            <Microphone size={11} className="text-[#42D6C3]" weight="fill" />
          ) : (
            <MicrophoneSlash size={11} className="text-[#FF7185]" weight="fill" />
          )}
          {showVideo ? (
            <VideoCamera size={11} className="text-[#42D6C3]" weight="fill" />
          ) : (
            <VideoCameraSlash size={11} className="text-[#B7AED0]" />
          )}
        </span>
      </div>
    </div>
  );
}

export function PreJoinGreenRoom({
  roomTitle,
  userName,
  roleLabel,
  videoDevices,
  audioInputs,
  audioOutputs,
  selectedVideoId,
  selectedAudioId,
  selectedOutputId,
  setSelectedVideoId,
  setSelectedAudioId,
  setSelectedOutputId,
  onJoin,
  leaveHref,
}: {
  roomTitle: string;
  userName: string;
  roleLabel: string;
  videoDevices: MediaDeviceInfo[];
  audioInputs: MediaDeviceInfo[];
  audioOutputs: MediaDeviceInfo[];
  selectedVideoId: string;
  selectedAudioId: string;
  selectedOutputId: string;
  setSelectedVideoId: (id: string) => void;
  setSelectedAudioId: (id: string) => void;
  setSelectedOutputId: (id: string) => void;
  onJoin: (opts: { video: boolean; audio: boolean }) => void;
  leaveHref: string;
}) {
  const previewRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [testing, setTesting] = useState(false);
  const [camReady, setCamReady] = useState(false);
  const [micReady, setMicReady] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [permError, setPermError] = useState("");
  const [joinWithCam, setJoinWithCam] = useState(true);
  const [joinWithMic, setJoinWithMic] = useState(true);

  const stopPreview = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => stopPreview, []);

  const runDeviceCheck = async () => {
    setTesting(true);
    setPermError("");
    stopPreview();
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: selectedVideoId ? { deviceId: { exact: selectedVideoId } } : true,
        audio: selectedAudioId ? { deviceId: { exact: selectedAudioId } } : true,
      });
      streamRef.current = s;
      if (previewRef.current) previewRef.current.srcObject = s;
      setCamReady(s.getVideoTracks().length > 0);
      setMicReady(s.getAudioTracks().length > 0);

      // Live mic level meter
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(s);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = setInterval(() => {
        if (!streamRef.current) {
          clearInterval(tick);
          ctx.close().catch(() => {});
          return;
        }
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setMicLevel(Math.min(100, Math.round(avg * 1.6)));
      }, 100);
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Permission blocked. Click the camera icon in your browser address bar to allow audio/video."
          : "No camera/mic detected. You can still enter the studio with chord visuals & chat.";
      setPermError(msg);
      setCamReady(false);
      setMicReady(false);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="max-w-3xl w-full mx-auto rounded-3xl bg-[#1D1733] border border-[#362B5C] shadow-2xl p-6 sm:p-8 text-[#FAF7FF] space-y-6">
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#42D6C3]/15 border border-[#42D6C3]/40 text-[#42D6C3] text-[11px] font-mono font-bold uppercase">
          <WifiHigh size={13} /> Pre-Join Sound & Camera Check
        </span>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold">{roomTitle}</h1>
        <p className="text-xs text-[#B7AED0]">
          Joining as <strong className="text-white">{userName}</strong> ({roleLabel}). Test your camera & mic before entering.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        <div className="md:col-span-7 space-y-3">
          <div className="aspect-video rounded-2xl bg-[#141024] border border-[#362B5C] overflow-hidden relative flex items-center justify-center">
            <video ref={previewRef} autoPlay playsInline muted className={`w-full h-full object-cover scale-x-[-1] ${camReady && joinWithCam ? "block" : "hidden"}`} />
            {(!camReady || !joinWithCam) && (
              <div className="flex flex-col items-center gap-2 p-4 text-center">
                <MusicianAvatar name={userName} size="lg" />
                <span className="text-xs text-[#B7AED0]">
                  {camReady ? "Camera off for join" : "Click Test Camera & Mic below"}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={testing}
              onClick={runDeviceCheck}
              className="px-4 py-2 rounded-full bg-[#271F42] hover:bg-[#362B5C] border border-[#473A75] text-xs font-bold text-[#42D6C3] cursor-pointer"
            >
              {testing ? "Checking…" : "Test camera & mic"}
            </button>
            <div className="flex-1 flex items-center gap-2">
              <Microphone size={14} className={micReady ? "text-[#42D6C3]" : "text-[#9C92BA]"} />
              <div className="flex-1 h-2 rounded-full bg-[#141024] overflow-hidden">
                <div className="h-full bg-[#42D6C3] transition-all duration-75" style={{ width: `${micLevel}%` }} />
              </div>
            </div>
          </div>

          {permError && (
            <div className="flex items-start gap-2 rounded-xl bg-[#FFD45C]/15 border border-[#FFD45C]/40 px-3 py-2 text-xs text-[#FFE699]">
              <WarningCircle size={15} className="shrink-0 mt-0.5" /> {permError}
            </div>
          )}
        </div>

        <div className="md:col-span-5 space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="font-bold text-[#B7AED0] uppercase">Camera</span>
            <select value={selectedVideoId} onChange={(e) => setSelectedVideoId(e.target.value)} className="w-full rounded-xl bg-[#141024] border border-[#473A75] px-3 py-2 text-[#FAF7FF]">
              <option value="">Default camera</option>
              {videoDevices.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>)}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="font-bold text-[#B7AED0] uppercase">Microphone</span>
            <select value={selectedAudioId} onChange={(e) => setSelectedAudioId(e.target.value)} className="w-full rounded-xl bg-[#141024] border border-[#473A75] px-3 py-2 text-[#FAF7FF]">
              <option value="">Default microphone</option>
              {audioInputs.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Microphone ${i + 1}`}</option>)}
            </select>
          </label>
          {audioOutputs.length > 0 && (
            <label className="block space-y-1">
              <span className="font-bold text-[#B7AED0] uppercase">Speakers</span>
              <select value={selectedOutputId} onChange={(e) => setSelectedOutputId(e.target.value)} className="w-full rounded-xl bg-[#141024] border border-[#473A75] px-3 py-2 text-[#FAF7FF]">
                <option value="">Default output</option>
                {audioOutputs.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Speaker ${i + 1}`}</option>)}
              </select>
            </label>
          )}

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setJoinWithCam((v) => !v)} className={`flex-1 py-2 rounded-full font-bold border cursor-pointer ${joinWithCam ? "bg-[#7954E8] border-[#7954E8] text-white" : "bg-[#141024] border-[#473A75] text-[#B7AED0]"}`}>
              {joinWithCam ? "Cam ON" : "Cam OFF"}
            </button>
            <button type="button" onClick={() => setJoinWithMic((v) => !v)} className={`flex-1 py-2 rounded-full font-bold border cursor-pointer ${joinWithMic ? "bg-[#42D6C3] border-[#42D6C3] text-[#142F2C]" : "bg-[#141024] border-[#473A75] text-[#B7AED0]"}`}>
              {joinWithMic ? "Mic ON" : "Mic OFF"}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              stopPreview();
              onJoin({ video: joinWithCam, audio: joinWithMic });
            }}
            className="w-full py-3 rounded-full bg-[#42D6C3] hover:bg-[#34C4B2] text-[#142F2C] text-sm font-extrabold cursor-pointer transition mt-2"
          >
            Enter Live Studio
          </button>
          <a href={leaveHref} className="block w-full text-center py-2 text-xs text-[#B7AED0] hover:text-white">
            Cancel & return to dashboard
          </a>
        </div>
      </div>
    </div>
  );
}
