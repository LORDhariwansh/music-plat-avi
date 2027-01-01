import { getDb } from "@/lib/db/client";
import { safeJsonParse } from "@/lib/utils";

export function resolveRoomContext(roomId: string) {
  const db = getDb();
  const booking = db
    .prepare(
      `SELECT b.*, u.full_name as teacher_name, s.full_name as student_name
       FROM class_bookings b
       JOIN users u ON u.id = b.teacher_id
       JOIN users s ON s.id = b.student_id
       WHERE b.room_id = ?`
    )
    .get(roomId) as Record<string, unknown> | undefined;

  if (booking) {
    return {
      kind: "booking" as const,
      roomId,
      title: String(booking.title),
      mode: String(booking.mode),
      instrument: String(booking.instrument),
      teacherId: String(booking.teacher_id),
      studentId: String(booking.student_id),
      teacherName: String(booking.teacher_name),
      status: String(booking.status),
      scheduledStartUtc: String(booking.scheduled_start_utc),
      durationMins: Number(booking.duration_mins),
      bookingId: String(booking.id),
      groupClassId: booking.group_class_id ? String(booking.group_class_id) : null,
    };
  }

  const groupClass = db
    .prepare(
      `SELECT gc.*, u.full_name as teacher_name
       FROM group_classes gc JOIN users u ON u.id = gc.teacher_id
       WHERE gc.room_id = ?`
    )
    .get(roomId) as Record<string, unknown> | undefined;

  if (groupClass) {
    return {
      kind: "group" as const,
      roomId,
      title: String(groupClass.title),
      mode: "group",
      instrument: String(groupClass.instrument),
      teacherId: String(groupClass.teacher_id),
      studentId: null,
      teacherName: String(groupClass.teacher_name),
      status: String(groupClass.status),
      scheduledStartUtc: String(groupClass.scheduled_start_utc),
      durationMins: Number(groupClass.duration_mins),
      bookingId: null,
      groupClassId: String(groupClass.id),
    };
  }

  const interview = db
    .prepare(
      `SELECT ti.*, ta.full_name as candidate_name, ta.user_id as candidate_user_id,
              ta.instruments, u.full_name as interviewer_name
       FROM teacher_interviews ti
       JOIN teacher_applications ta ON ta.id = ti.application_id
       JOIN users u ON u.id = ti.interviewer_id
       WHERE ti.room_id = ?`
    )
    .get(roomId) as Record<string, unknown> | undefined;

  if (interview) {
    const insts = safeJsonParse<string[]>(String(interview.instruments), ["guitar"]);
    return {
      kind: "interview" as const,
      roomId,
      title: `Teacher Audition: ${String(interview.candidate_name)}`,
      mode: "interview",
      instrument: insts[0] || "guitar",
      teacherId: String(interview.interviewer_id),
      studentId: String(interview.candidate_user_id),
      teacherName: String(interview.interviewer_name),
      status: String(interview.status),
      scheduledStartUtc: String(interview.scheduled_start_utc),
      durationMins: Number(interview.duration_mins),
      bookingId: null,
      groupClassId: null,
      applicationId: String(interview.application_id),
    };
  }

  return null;
}
