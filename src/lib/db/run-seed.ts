import { getDb } from "./client";

const db = getDb();
const counts = {
  users: (db.prepare("SELECT COUNT(*) as c FROM users").get() as { c: number }).c,
  teachers: (db.prepare("SELECT COUNT(*) as c FROM teacher_profiles").get() as { c: number }).c,
  applications: (db.prepare("SELECT COUNT(*) as c FROM teacher_applications").get() as { c: number }).c,
  bookings: (db.prepare("SELECT COUNT(*) as c FROM class_bookings").get() as { c: number }).c,
  chords: (db.prepare("SELECT COUNT(*) as c FROM chord_events").get() as { c: number }).c,
};
console.log("TuneBridge DB ready:", counts);
