import crypto from "node:crypto";

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface VideoRoomToken {
  provider: "livekit" | "agora" | "webrtc_mesh";
  url: string | null;
  token: string;
  roomId: string;
  identity: string;
  isExternalConfigured: boolean;
  iceServers: IceServerConfig[];
  realtimeSignaling: "supabase" | "sse";
  notice?: string;
}

export function getIceServers(): IceServerConfig[] {
  const servers: IceServerConfig[] = [
    {
      urls: [
        "stun:stun.l.google.com:19302",
        "stun:stun1.l.google.com:19302",
      ],
    },
  ];

  const turnUrl = process.env.TURN_URL || process.env.NEXT_PUBLIC_TURN_URL;
  const turnUser = process.env.TURN_USERNAME;
  const turnCred = process.env.TURN_CREDENTIAL;
  if (turnUrl && turnUrl.trim()) {
    servers.push({
      urls: turnUrl
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      username: turnUser || undefined,
      credential: turnCred || undefined,
    });
  }

  return servers;
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function signLiveKitJwt(
  apiKey: string,
  apiSecret: string,
  payload: Record<string, unknown>
): string {
  const header = base64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64Url(JSON.stringify(payload));
  const sig = crypto
    .createHmac("sha256", apiSecret)
    .update(`${header}.${body}`)
    .digest();
  return `${header}.${body}.${base64Url(sig)}`;
}

export function createClassroomToken(params: {
  roomId: string;
  userId: string;
  userName: string;
  canPublish: boolean;
  isHost: boolean;
}): VideoRoomToken {
  const configured = (process.env.VIDEO_PROVIDER || "webrtc_mesh").toLowerCase();
  const lkUrl = process.env.LIVEKIT_URL;
  const lkKey = process.env.LIVEKIT_API_KEY;
  const lkSecret = process.env.LIVEKIT_API_SECRET;
  const iceServers = getIceServers();

  const hasSupabaseRealtime = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
  const realtimeSignaling: "supabase" | "sse" = hasSupabaseRealtime
    ? "supabase"
    : "sse";

  if (configured === "livekit" && lkUrl && lkKey && lkSecret) {
    const now = Math.floor(Date.now() / 1000);
    const token = signLiveKitJwt(lkKey, lkSecret, {
      iss: lkKey,
      sub: params.userId,
      name: params.userName,
      nbf: now - 5,
      exp: now + 60 * 60 * 4,
      video: {
        room: params.roomId,
        roomJoin: true,
        canPublish: params.canPublish,
        canSubscribe: true,
        canPublishData: true,
        roomAdmin: params.isHost,
      },
    });
    return {
      provider: "livekit",
      url: lkUrl,
      token,
      roomId: params.roomId,
      identity: params.userId,
      isExternalConfigured: true,
      iceServers,
      realtimeSignaling,
    };
  }

  if (
    configured === "agora" &&
    process.env.AGORA_APP_ID &&
    process.env.AGORA_APP_CERTIFICATE
  ) {
    return {
      provider: "agora",
      url: null,
      token: `agora-adapter-ready:${params.roomId}`,
      roomId: params.roomId,
      identity: params.userId,
      isExternalConfigured: true,
      iceServers,
      realtimeSignaling,
      notice:
        "Agora credentials detected; install agora-rtc-sdk-ng or use built-in WebRTC Mesh.",
    };
  }

  const secret = process.env.SESSION_SECRET || "tunebridge-dev-session-secret";
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 4;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${params.roomId}:${params.userId}:${params.isHost ? 1 : 0}:${exp}`)
    .digest("hex")
    .slice(0, 24);

  const hasTurn = iceServers.some((s) =>
    Array.isArray(s.urls)
      ? s.urls.some((u) => u.startsWith("turn"))
      : s.urls.startsWith("turn")
  );

  return {
    provider: "webrtc_mesh",
    url: null,
    token: `rtc_${exp}_${sig}`,
    roomId: params.roomId,
    identity: params.userId,
    isExternalConfigured: hasTurn,
    iceServers,
    realtimeSignaling,
    notice: hasTurn
      ? undefined
      : "Live peer-to-peer WebRTC active (STUN). Configure TURN_URL or LIVEKIT_URL for strict corporate NAT traversal & large group SFU scaling.",
  };
}
