import crypto from "node:crypto";

export interface VideoRoomToken {
  provider: "livekit" | "agora" | "sandbox";
  url: string | null;
  token: string;
  roomId: string;
  identity: string;
  isExternalConfigured: boolean;
  notice?: string;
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
  const configured = (process.env.VIDEO_PROVIDER || "sandbox").toLowerCase();
  const lkUrl = process.env.LIVEKIT_URL;
  const lkKey = process.env.LIVEKIT_API_KEY;
  const lkSecret = process.env.LIVEKIT_API_SECRET;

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
    };
  }

  if (configured === "agora" && process.env.AGORA_APP_ID && process.env.AGORA_APP_CERTIFICATE) {
    return {
      provider: "agora",
      url: null,
      token: `agora-adapter-ready:${params.roomId}`,
      roomId: params.roomId,
      identity: params.userId,
      isExternalConfigured: true,
      notice: "Agora credentials detected; install agora-rtc-sdk-ng to bind media track renderer.",
    };
  }

  return {
    provider: "sandbox",
    url: null,
    token: `sbx_${params.roomId}_${params.userId}`,
    roomId: params.roomId,
    identity: params.userId,
    isExternalConfigured: false,
    notice:
      "Local Studio Sandbox Mode active (real browser camera/mic + multi-user SSE real-time chord/chat/whiteboard sync). Configure LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET for multi-region HD WebRTC SFU.",
  };
}
