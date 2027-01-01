"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChatCircle, PaperPlaneRight, VideoCamera } from "@phosphor-icons/react";
import { useApp } from "@/components/providers/AppProviders";
import { MusicianAvatar } from "@/components/ui/MusicUI";

interface Thread {
  room_id: string;
  title: string;
  mode: string;
  status: string;
  teacher_name: string;
  student_name: string;
  message_count: number;
  last_message: string | null;
  last_message_at: string | null;
}

interface MessageRow {
  id: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  body: string;
  created_at: string;
}

export function MessagesPanel() {
  const { user } = useApp();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const load = useCallback(async (roomId?: string | null) => {
    setLoading(true);
    try {
      const qs = roomId ? `?roomId=${encodeURIComponent(roomId)}` : "";
      const res = await fetch(`/api/messages${qs}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setThreads(d.threads || []);
        setSelectedRoomId(d.selectedRoomId || null);
        setMessages(d.messages || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoomId || !draft.trim()) return;
    setSending(true);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId: selectedRoomId, body: draft.trim() }),
      });
      if (res.ok) {
        const d = await res.json();
        setMessages((prev) => [...prev, d.message]);
        setDraft("");
      }
    } finally {
      setSending(false);
    }
  };

  if (loading && threads.length === 0) {
    return (
      <div className="rounded-3xl bg-white border border-[#EDE3D5] p-8 text-center text-sm text-[#786F8C]">
        Loading conversations…
      </div>
    );
  }

  if (threads.length === 0) {
    return (
      <div className="rounded-3xl bg-white border border-dashed border-[#DFD5FF] p-10 text-center space-y-2">
        <ChatCircle size={32} className="mx-auto text-[#7954E8]" weight="duotone" />
        <h3 className="font-display text-lg font-extrabold text-[#29243A]">No message threads yet</h3>
        <p className="text-sm text-[#584F6E] max-w-md mx-auto">
          Conversations unlock automatically once you book or host a lesson. Zero placeholder messages are shown here.
        </p>
      </div>
    );
  }

  const activeThread = threads.find((t) => t.room_id === selectedRoomId) || threads[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft p-3 space-y-1.5 max-h-[520px] overflow-y-auto">
        {threads.map((t) => {
          const otherName = user?.role === "teacher" ? t.student_name : t.teacher_name;
          const active = t.room_id === activeThread?.room_id;
          return (
            <button
              key={t.room_id}
              type="button"
              onClick={() => load(t.room_id)}
              className={`w-full text-left rounded-2xl p-3 flex items-start gap-3 transition cursor-pointer ${
                active ? "bg-[#F2EDFF] border border-[#DFD5FF]" : "hover:bg-[#FFF9F1] border border-transparent"
              }`}
            >
              <MusicianAvatar name={otherName} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="font-bold text-sm text-[#29243A] truncate">{otherName}</div>
                <div className="text-[11px] font-semibold text-[#7954E8] truncate">{t.title}</div>
                <div className="text-xs text-[#786F8C] truncate mt-0.5">
                  {t.last_message || "No messages yet"}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="lg:col-span-8 rounded-3xl bg-white border border-[#EDE3D5] shadow-card-soft flex flex-col min-h-[420px] max-h-[560px]">
        <div className="px-5 py-4 border-b border-[#F4ECE1] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-display font-bold text-[#29243A] truncate">{activeThread?.title}</div>
            <div className="text-xs text-[#786F8C]">
              {activeThread?.teacher_name} · {activeThread?.student_name}
            </div>
          </div>
          {activeThread && (
            <Link
              href={`/classroom/${activeThread.room_id}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#29243A] text-white text-xs font-bold shrink-0"
            >
              <VideoCamera size={14} weight="fill" /> Open Studio
            </Link>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {messages.length === 0 ? (
            <p className="text-sm text-[#786F8C] text-center py-10">
              Start the conversation about your upcoming lesson.
            </p>
          ) : (
            messages.map((m) => {
              const mine = m.sender_id === user?.id;
              return (
                <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm ${
                      mine
                        ? "bg-[#7954E8] text-white rounded-br-sm"
                        : "bg-[#FFF3E4] text-[#29243A] rounded-bl-sm"
                    }`}
                  >
                    {!mine && (
                      <div className="text-[10px] font-bold text-[#5030AD] mb-0.5">
                        {m.sender_name}
                      </div>
                    )}
                    <p className="whitespace-pre-wrap">{m.body}</p>
                    <div className={`text-[10px] mt-1 ${mine ? "text-white/70" : "text-[#786F8C]"}`}>
                      {new Date(m.created_at).toLocaleString()}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={sendMessage} className="p-4 border-t border-[#F4ECE1] flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a message…"
            className="flex-1 rounded-full border border-[#DFD5FF] bg-[#FFF9F1]/40 px-4 py-2.5 text-sm focus:bg-white focus:border-[#7954E8] focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#7954E8] hover:bg-[#5030AD] disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
          >
            <PaperPlaneRight size={15} weight="fill" /> Send
          </button>
        </form>
      </div>
    </div>
  );
}
