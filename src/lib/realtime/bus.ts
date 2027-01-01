import { EventEmitter } from "node:events";

export interface RoomRealtimeEvent {
  type:
    | "chord"
    | "note"
    | "chat"
    | "participant"
    | "whiteboard"
    | "whiteboard_clear"
    | "hand_raise"
    | "bookmark"
    | "recording_consent"
    | "material"
    | "class_ended"
    | "sheet_highlight"
    | "rtc_join"
    | "rtc_offer"
    | "rtc_answer"
    | "rtc_ice"
    | "rtc_leave"
    | "rtc_peer_state";
  roomId: string;
  toUserId?: string;
  fromUserId?: string;
  payload: unknown;
  sentAt: string;
}

declare global {
  // eslint-disable-next-line no-var
  var __tbRoomBus: EventEmitter | undefined;
}

function getBus(): EventEmitter {
  if (!globalThis.__tbRoomBus) {
    globalThis.__tbRoomBus = new EventEmitter();
    globalThis.__tbRoomBus.setMaxListeners(500);
  }
  return globalThis.__tbRoomBus;
}

export function publishRoomEvent(event: Omit<RoomRealtimeEvent, "sentAt">): void {
  const full: RoomRealtimeEvent = { ...event, sentAt: new Date().toISOString() };
  getBus().emit(`room:${event.roomId}`, full);
}

export function subscribeRoomEvents(
  roomId: string,
  handler: (event: RoomRealtimeEvent) => void
): () => void {
  const bus = getBus();
  const channel = `room:${roomId}`;
  bus.on(channel, handler);
  return () => {
    bus.off(channel, handler);
  };
}
