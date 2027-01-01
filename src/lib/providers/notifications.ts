import { getDb, newId } from "@/lib/db/client";

export type NotificationChannel = "in_app" | "email" | "whatsapp" | "sms" | "push";

export interface NotificationPayload {
  userId: string;
  category:
    | "booking"
    | "payment"
    | "reminder"
    | "application"
    | "reschedule"
    | "homework"
    | "summary"
    | "payout"
    | "system";
  title: string;
  body: string;
  linkUrl?: string;
  emailTo?: string;
  channels?: NotificationChannel[];
}

export async function dispatchNotification(payload: NotificationPayload): Promise<void> {
  const db = getDb();
  const channels = payload.channels || ["in_app", "email"];

  if (channels.includes("in_app")) {
    db.prepare(`
      INSERT INTO notifications (id, user_id, channel, category, title, body, link_url, is_read)
      VALUES (?, ?, 'in_app', ?, ?, ?, ?, 0)
    `).run(
      newId("ntf"),
      payload.userId,
      payload.category,
      payload.title,
      payload.body,
      payload.linkUrl || null
    );
  }

  if (channels.includes("email")) {
    let recipient = payload.emailTo;
    if (!recipient) {
      const u = db
        .prepare("SELECT email FROM users WHERE id = ?")
        .get(payload.userId) as { email: string } | undefined;
      recipient = u?.email;
    }

    if (recipient) {
      if (process.env.EMAIL_PROVIDER === "resend" && process.env.RESEND_API_KEY) {
        try {
          await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            },
            body: JSON.stringify({
              from: process.env.EMAIL_FROM || "TuneBridge <noreply@tunebridge.io>",
              to: recipient,
              subject: payload.title,
              text: `${payload.body}\n\nOpen: ${payload.linkUrl || "/"}`,
            }),
          });
        } catch (err) {
          console.warn("[notifications] Resend email failed:", err);
        }
      } else {
        // Console adapter in dev (does not claim external delivery)
        console.info(`[email:console] to=${recipient} subject="${payload.title}"`);
      }
    }
  }
  // Future adapters: WhatsApp (WHATSAPP_API_TOKEN), SMS (SMS_PROVIDER_KEY), Web Push (VAPID)
}
