"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient, type RealtimeChannel } from "@supabase/supabase-js";

export interface IceServerOption {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface RemotePeer {
  userId: string;
  name: string;
  role: string;
  stream: MediaStream | null;
  connectionState: RTCPeerConnectionState | "new" | "reconnecting";
  camOn: boolean;
  micOn: boolean;
}

export interface SignalEnvelope {
  id?: string;
  type: "rtc_join" | "rtc_offer" | "rtc_answer" | "rtc_ice" | "rtc_leave" | "rtc_peer_state";
  fromUserId: string;
  fromName: string;
  fromRole: string;
  toUserId?: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  camOn?: boolean;
  micOn?: boolean;
}

interface UseRoomWebRTCOptions {
  roomId: string;
  myUserId: string | null;
  myName: string;
  myRole: string;
  enabled: boolean;
  isMutedByHost: boolean;
  iceServers: IceServerOption[];
  realtimeConfig: { url: string; publicKey: string } | null;
  postSignalFallback: (event: {
    type: SignalEnvelope["type"];
    toUserId?: string;
    payload: Record<string, unknown>;
  }) => Promise<unknown>;
}

export function useRoomWebRTC(opts: UseRoomWebRTCOptions) {
  const {
    roomId,
    myUserId,
    myName,
    myRole,
    enabled,
    isMutedByHost,
    iceServers,
    realtimeConfig,
    postSignalFallback,
  } = opts;

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [camOn, setCamOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [mediaError, setMediaError] = useState("");
  const [remotePeers, setRemotePeers] = useState<RemotePeer[]>([]);
  const [signalingTransport, setSignalingTransport] = useState<"supabase" | "sse">("sse");

  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputs, setAudioOutputs] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState("");
  const [selectedAudioId, setSelectedAudioId] = useState("");
  const [selectedOutputId, setSelectedOutputId] = useState("");

  const localStreamRef = useRef<MediaStream | null>(null);
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const peersMetaRef = useRef<Map<string, Omit<RemotePeer, "stream">>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const seenSignalsRef = useRef<Set<string>>(new Set());
  const channelRef = useRef<RealtimeChannel | null>(null);
  const camOnRef = useRef(false);
  const micOnRef = useRef(false);
  const isMutedByHostRef = useRef(isMutedByHost);
  const iceServersRef = useRef(iceServers);
  const realtimeUrl = realtimeConfig?.url || "";
  const realtimeKey = realtimeConfig?.publicKey || "";

  useEffect(() => {
    camOnRef.current = camOn;
    micOnRef.current = micOn;
    isMutedByHostRef.current = isMutedByHost;
    iceServersRef.current = iceServers;
  }, [camOn, micOn, isMutedByHost, iceServers]);

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setVideoDevices(devices.filter((d) => d.kind === "videoinput"));
      setAudioInputs(devices.filter((d) => d.kind === "audioinput"));
      setAudioOutputs(devices.filter((d) => d.kind === "audiooutput"));
    } catch {
      // Ignore permission restrictions before capture
    }
  }, []);

  useEffect(() => {
    refreshDevices();
    navigator.mediaDevices?.addEventListener?.("devicechange", refreshDevices);
    return () => {
      navigator.mediaDevices?.removeEventListener?.("devicechange", refreshDevices);
    };
  }, [refreshDevices]);

  const syncRemotePeers = useCallback(() => {
    const list: RemotePeer[] = [];
    for (const [uid, meta] of peersMetaRef.current.entries()) {
      list.push({
        ...meta,
        stream: remoteStreamsRef.current.get(uid) || null,
      });
    }
    setRemotePeers(list);
  }, []);

  const sendSignal = useCallback(
    async (env: Omit<SignalEnvelope, "fromUserId" | "fromName" | "fromRole">) => {
      if (!myUserId) return;
      const full: SignalEnvelope = {
        ...env,
        id: env.id || `${myUserId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        fromUserId: myUserId,
        fromName: myName,
        fromRole: myRole,
      };

      // Send over Supabase Realtime Broadcast (works across Vercel serverless instances)
      if (channelRef.current) {
        try {
          await channelRef.current.send({
            type: "broadcast",
            event: "rtc",
            payload: full,
          });
        } catch {
          // Fall through to SSE POST fallback
        }
      }

      // Also mirror through server-authorized SSE POST so local single-node dev always delivers
      try {
        await postSignalFallback({
          type: full.type,
          toUserId: full.toUserId,
          payload: {
            id: full.id,
            sdp: full.sdp,
            candidate: full.candidate,
            camOn: full.camOn,
            micOn: full.micOn,
          },
        });
      } catch {
        // Non-fatal if Realtime already delivered
      }
    },
    [myUserId, myName, myRole, postSignalFallback]
  );

  const closePeer = useCallback(
    (peerId: string) => {
      const pc = pcsRef.current.get(peerId);
      if (pc) {
        try {
          pc.close();
        } catch {
          // ignore
        }
        pcsRef.current.delete(peerId);
      }
      remoteStreamsRef.current.delete(peerId);
      peersMetaRef.current.delete(peerId);
      syncRemotePeers();
    },
    [syncRemotePeers]
  );

  const attachLocalTracks = useCallback((pc: RTCPeerConnection) => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const senders = pc.getSenders();
    for (const track of stream.getTracks()) {
      const exists = senders.some((s) => s.track && s.track.kind === track.kind);
      if (!exists) {
        pc.addTrack(track, stream);
      }
    }
  }, []);

  const getOrCreatePeer = useCallback(
    (peerId: string, name: string, role: string): RTCPeerConnection => {
      const existing = pcsRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      peersMetaRef.current.set(peerId, {
        userId: peerId,
        name: name || "Participant",
        role: role || "student",
        connectionState: "new",
        camOn: false,
        micOn: false,
      });

      attachLocalTracks(pc);

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendSignal({
            type: "rtc_ice",
            toUserId: peerId,
            candidate: e.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (e) => {
        let remoteStream = remoteStreamsRef.current.get(peerId);
        if (!remoteStream) {
          remoteStream = e.streams[0] ? e.streams[0] : new MediaStream();
          remoteStreamsRef.current.set(peerId, remoteStream);
        }
        if (!e.streams[0] && !remoteStream.getTracks().some((t) => t.id === e.track.id)) {
          remoteStream.addTrack(e.track);
        }
        const updateTrackMeta = () => {
          const curStream = remoteStreamsRef.current.get(peerId);
          const curMeta = peersMetaRef.current.get(peerId);
          if (curStream && curMeta) {
            peersMetaRef.current.set(peerId, {
              ...curMeta,
              camOn: curStream.getVideoTracks().some((t) => t.enabled && t.readyState === "live"),
              micOn: curStream.getAudioTracks().some((t) => t.enabled && t.readyState === "live"),
            });
            syncRemotePeers();
          }
        };
        e.track.onunmute = updateTrackMeta;
        e.track.onmute = updateTrackMeta;
        e.track.onended = updateTrackMeta;
        updateTrackMeta();
      };

      pc.onconnectionstatechange = () => {
        const meta = peersMetaRef.current.get(peerId);
        if (meta) {
          peersMetaRef.current.set(peerId, {
            ...meta,
            connectionState: pc.connectionState === "disconnected" ? "reconnecting" : pc.connectionState,
          });
          syncRemotePeers();
        }
        if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
          try {
            pc.restartIce();
            if (myUserId && myUserId > peerId) {
              pc.createOffer({ iceRestart: true })
                .then(async (offer) => {
                  await pc.setLocalDescription(offer);
                  await sendSignal({ type: "rtc_offer", toUserId: peerId, sdp: offer });
                })
                .catch(() => {});
            }
          } catch {
            // ignore
          }
        }
      };

      pcsRef.current.set(peerId, pc);
      syncRemotePeers();
      return pc;
    },
    [attachLocalTracks, myUserId, sendSignal, syncRemotePeers]
  );

  const handleSignal = useCallback(
    async (env: SignalEnvelope) => {
      if (!myUserId || !env.fromUserId || env.fromUserId === myUserId) return;
      if (env.toUserId && env.toUserId !== myUserId) return;
      if (env.id) {
        if (seenSignalsRef.current.has(env.id)) return;
        seenSignalsRef.current.add(env.id);
        if (seenSignalsRef.current.size > 400) {
          const first = seenSignalsRef.current.values().next().value;
          if (first) seenSignalsRef.current.delete(first);
        }
      }

      try {
        if (env.type === "rtc_join") {
          const pc = getOrCreatePeer(env.fromUserId, env.fromName, env.fromRole);
          // Deterministic tie-breaker: larger userId creates the offer
          if (myUserId > env.fromUserId) {
            const offer = await pc.createOffer({
              offerToReceiveAudio: true,
              offerToReceiveVideo: true,
            });
            await pc.setLocalDescription(offer);
            await sendSignal({
              type: "rtc_offer",
              toUserId: env.fromUserId,
              sdp: offer,
              camOn: camOnRef.current,
              micOn: micOnRef.current,
            });
          } else {
            // Announce presence back so the larger peer initiates the offer
            await sendSignal({
              type: "rtc_peer_state",
              toUserId: env.fromUserId,
              camOn: camOnRef.current,
              micOn: micOnRef.current,
            });
          }
        } else if (env.type === "rtc_offer" && env.sdp) {
          const pc = getOrCreatePeer(env.fromUserId, env.fromName, env.fromRole);
          if (pc.signalingState !== "stable") {
            await pc.setLocalDescription({ type: "rollback" }).catch(() => {});
          }
          await pc.setRemoteDescription(new RTCSessionDescription(env.sdp));
          attachLocalTracks(pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendSignal({
            type: "rtc_answer",
            toUserId: env.fromUserId,
            sdp: answer,
            camOn: camOnRef.current,
            micOn: micOnRef.current,
          });
        } else if (env.type === "rtc_answer" && env.sdp) {
          const pc = pcsRef.current.get(env.fromUserId);
          if (pc && pc.signalingState === "have-local-offer") {
            await pc.setRemoteDescription(new RTCSessionDescription(env.sdp));
          }
        } else if (env.type === "rtc_ice" && env.candidate) {
          const pc = pcsRef.current.get(env.fromUserId);
          if (pc) {
            await pc.addIceCandidate(new RTCIceCandidate(env.candidate)).catch(() => {});
          }
        } else if (env.type === "rtc_peer_state") {
          const hadPeer = pcsRef.current.has(env.fromUserId);
          const pc = getOrCreatePeer(env.fromUserId, env.fromName, env.fromRole);
          const meta = peersMetaRef.current.get(env.fromUserId);
          if (meta) {
            peersMetaRef.current.set(env.fromUserId, {
              ...meta,
              camOn: env.camOn ?? meta.camOn,
              micOn: env.micOn ?? meta.micOn,
            });
            syncRemotePeers();
          }
          // Anti-deadlock: if the smaller-ID peer was waiting and replied rtc_peer_state,
          // the larger-ID peer initiates the offer immediately.
          if (!hadPeer && myUserId > env.fromUserId) {
            const offer = await pc.createOffer({
              offerToReceiveAudio: true,
              offerToReceiveVideo: true,
            });
            await pc.setLocalDescription(offer);
            await sendSignal({
              type: "rtc_offer",
              toUserId: env.fromUserId,
              sdp: offer,
              camOn: camOnRef.current,
              micOn: micOnRef.current,
            });
          }
        } else if (env.type === "rtc_leave") {
          closePeer(env.fromUserId);
        }
      } catch {
        // Guard against transient SDP ordering errors
      }
    },
    [attachLocalTracks, closePeer, getOrCreatePeer, myUserId, sendSignal, syncRemotePeers]
  );

  // Enforce host mute lock immediately on local audio tracks
  useEffect(() => {
    if (isMutedByHost && localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
      setMicOn(false);
      sendSignal({ type: "rtc_peer_state", camOn: camOnRef.current, micOn: false });
    }
  }, [isMutedByHost, sendSignal]);

  // Connect signaling channel (Supabase Realtime if configured + fallback SSE)
  useEffect(() => {
    if (!enabled || !myUserId || !roomId) return;

    let supabaseCleanup: (() => void) | null = null;
    if (realtimeUrl && realtimeKey) {
      try {
        const sb = createClient(realtimeUrl, realtimeKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const ch = sb.channel(`tb-room:${roomId}`, {
          config: { broadcast: { self: false } },
        });
        ch.on("broadcast", { event: "rtc" }, ({ payload }) => {
          handleSignal(payload as SignalEnvelope);
        });
        ch.subscribe((status) => {
          if (status === "SUBSCRIBED") {
            channelRef.current = ch;
            setSignalingTransport("supabase");
            sendSignal({
              type: "rtc_join",
              camOn: camOnRef.current,
              micOn: micOnRef.current,
            });
          }
        });
        supabaseCleanup = () => {
          channelRef.current = null;
          sb.removeChannel(ch);
        };
      } catch {
        setSignalingTransport("sse");
      }
    }

    // Announce join immediately via active transport(s)
    const joinTimer = setTimeout(() => {
      sendSignal({
        type: "rtc_join",
        camOn: camOnRef.current,
        micOn: micOnRef.current,
      });
    }, 300);

    return () => {
      clearTimeout(joinTimer);
      sendSignal({ type: "rtc_leave" }).catch(() => {});
      supabaseCleanup?.();
      for (const peerId of Array.from(pcsRef.current.keys())) {
        closePeer(peerId);
      }
    };
  }, [closePeer, enabled, handleSignal, myUserId, realtimeKey, realtimeUrl, roomId, sendSignal]);

  const negotiateAllPeers = useCallback(async () => {
    for (const [peerId, pc] of pcsRef.current.entries()) {
      attachLocalTracks(pc);
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await sendSignal({
          type: "rtc_offer",
          toUserId: peerId,
          sdp: offer,
          camOn: camOnRef.current,
          micOn: micOnRef.current,
        });
      } catch {
        // ignore transient negotiation conflict
      }
    }
  }, [attachLocalTracks, sendSignal]);

  const startMedia = useCallback(
    async (optsIn?: { video?: boolean; audio?: boolean; videoDeviceId?: string; audioDeviceId?: string }) => {
      setMediaError("");
      const wantVideo = optsIn?.video ?? true;
      const wantAudio = optsIn?.audio ?? true;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: wantVideo
            ? optsIn?.videoDeviceId
              ? { deviceId: { exact: optsIn.videoDeviceId } }
              : true
            : false,
          audio: wantAudio
            ? optsIn?.audioDeviceId
              ? {
                  deviceId: { exact: optsIn.audioDeviceId },
                  echoCancellation: true,
                  noiseSuppression: true,
                }
              : { echoCancellation: true, noiseSuppression: true }
            : false,
        });

        // Stop previous camera/mic tracks
        localStreamRef.current?.getTracks().forEach((t) => t.stop());
        localStreamRef.current = stream;
        cameraTrackRef.current = stream.getVideoTracks()[0] || null;
        if (isMutedByHostRef.current) {
          stream.getAudioTracks().forEach((t) => {
            t.enabled = false;
          });
        }

        setLocalStream(stream);
        setCamOn(stream.getVideoTracks().some((t) => t.enabled));
        setMicOn(stream.getAudioTracks().some((t) => t.enabled));
        refreshDevices();

        await negotiateAllPeers();
        await sendSignal({
          type: "rtc_peer_state",
          camOn: stream.getVideoTracks().some((t) => t.enabled),
          micOn: stream.getAudioTracks().some((t) => t.enabled),
        });
        return true;
      } catch (err) {
        const msg =
          err instanceof DOMException && err.name === "NotAllowedError"
            ? "Camera/microphone permission denied. Allow access in your browser bar and retry."
            : err instanceof DOMException && err.name === "NotFoundError"
            ? "No camera or microphone found on this device. Chord visuals & chat remain live."
            : "Could not access camera/microphone. Check device permissions.";
        setMediaError(msg);
        return false;
      }
    },
    [negotiateAllPeers, refreshDevices, sendSignal]
  );

  const toggleCamera = useCallback(async () => {
    setMediaError("");
    const current = localStreamRef.current;
    const vidTrack = current?.getVideoTracks()[0];
    if (camOn && vidTrack) {
      vidTrack.enabled = false;
      setCamOn(false);
      sendSignal({ type: "rtc_peer_state", camOn: false, micOn: micOnRef.current });
      return;
    }
    if (vidTrack && vidTrack.readyState === "live") {
      vidTrack.enabled = true;
      setCamOn(true);
      sendSignal({ type: "rtc_peer_state", camOn: true, micOn: micOnRef.current });
      return;
    }
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: selectedVideoId ? { deviceId: { exact: selectedVideoId } } : true,
      });
      const newTrack = camStream.getVideoTracks()[0];
      cameraTrackRef.current = newTrack;
      if (localStreamRef.current) {
        localStreamRef.current.getVideoTracks().forEach((t) => {
          localStreamRef.current?.removeTrack(t);
          t.stop();
        });
        localStreamRef.current.addTrack(newTrack);
        setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      } else {
        localStreamRef.current = camStream;
        setLocalStream(camStream);
      }
      setCamOn(true);
      for (const pc of pcsRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (sender) await sender.replaceTrack(newTrack);
        else pc.addTrack(newTrack, localStreamRef.current!);
      }
      await negotiateAllPeers();
      sendSignal({ type: "rtc_peer_state", camOn: true, micOn: micOnRef.current });
      refreshDevices();
    } catch {
      setMediaError("No camera detected or permission denied. Live audio & chord visuals remain active.");
    }
  }, [camOn, negotiateAllPeers, refreshDevices, selectedVideoId, sendSignal]);

  const toggleMic = useCallback(async () => {
    setMediaError("");
    if (isMutedByHostRef.current) {
      setMediaError("Your microphone is currently muted by the teacher/host.");
      return;
    }
    const audTrack = localStreamRef.current?.getAudioTracks()[0];
    if (micOn && audTrack) {
      audTrack.enabled = false;
      setMicOn(false);
      sendSignal({ type: "rtc_peer_state", camOn: camOnRef.current, micOn: false });
      return;
    }
    if (audTrack && audTrack.readyState === "live") {
      audTrack.enabled = true;
      setMicOn(true);
      sendSignal({ type: "rtc_peer_state", camOn: camOnRef.current, micOn: true });
      return;
    }
    try {
      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: selectedAudioId ? { deviceId: { exact: selectedAudioId } } : true,
      });
      const newTrack = micStream.getAudioTracks()[0];
      if (localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((t) => {
          localStreamRef.current?.removeTrack(t);
          t.stop();
        });
        localStreamRef.current.addTrack(newTrack);
        setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      } else {
        localStreamRef.current = micStream;
        setLocalStream(micStream);
      }
      setMicOn(true);
      for (const pc of pcsRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === "audio");
        if (sender) await sender.replaceTrack(newTrack);
        else pc.addTrack(newTrack, localStreamRef.current!);
      }
      await negotiateAllPeers();
      sendSignal({ type: "rtc_peer_state", camOn: camOnRef.current, micOn: true });
      refreshDevices();
    } catch {
      setMediaError("Microphone permission denied or no microphone detected.");
    }
  }, [micOn, negotiateAllPeers, refreshDevices, selectedAudioId, sendSignal]);

  const stopScreenShare = useCallback(async () => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    setScreenOn(false);

    // Smoothly restore camera track on every peer connection
    const restoreTrack = cameraTrackRef.current && cameraTrackRef.current.readyState === "live"
      ? cameraTrackRef.current
      : null;

    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((t) => localStreamRef.current?.removeTrack(t));
      if (restoreTrack) localStreamRef.current.addTrack(restoreTrack);
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
    }
    for (const pc of pcsRef.current.values()) {
      const sender = pc.getSenders().find((s) => s.track?.kind === "video");
      if (sender && restoreTrack) {
        await sender.replaceTrack(restoreTrack);
      }
    }
    setCamOn(Boolean(restoreTrack && restoreTrack.enabled));
  }, []);

  const toggleScreenShare = useCallback(async () => {
    setMediaError("");
    if (screenOn) {
      await stopScreenShare();
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = displayStream.getVideoTracks()[0];
      screenStreamRef.current = displayStream;

      if (!localStreamRef.current) {
        localStreamRef.current = new MediaStream([screenTrack]);
      } else {
        localStreamRef.current.getVideoTracks().forEach((t) => localStreamRef.current?.removeTrack(t));
        localStreamRef.current.addTrack(screenTrack);
      }
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      setScreenOn(true);

      for (const pc of pcsRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (sender) await sender.replaceTrack(screenTrack);
        else pc.addTrack(screenTrack, localStreamRef.current!);
      }
      await negotiateAllPeers();
      screenTrack.onended = () => {
        stopScreenShare();
      };
    } catch {
      setMediaError("Screen share cancelled.");
    }
  }, [negotiateAllPeers, screenOn, stopScreenShare]);

  const stopAllMedia = useCallback(() => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    cameraTrackRef.current = null;
    setLocalStream(null);
    setCamOn(false);
    setMicOn(false);
    setScreenOn(false);
  }, []);

  useEffect(() => stopAllMedia, [stopAllMedia]);

  return {
    localStream,
    remotePeers,
    camOn,
    micOn,
    screenOn,
    mediaError,
    signalingTransport,
    videoDevices,
    audioInputs,
    audioOutputs,
    selectedVideoId,
    selectedAudioId,
    selectedOutputId,
    setSelectedVideoId,
    setSelectedAudioId,
    setSelectedOutputId,
    startMedia,
    toggleCamera,
    toggleMic,
    toggleScreenShare,
    stopAllMedia,
    handleIncomingSignal: handleSignal,
  };
}
