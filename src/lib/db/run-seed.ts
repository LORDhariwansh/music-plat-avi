import { getDb } from "./client";

const db = getDb();
const counts = {
  instruments: (db.prepare("SELECT COUNT(*) as c FROM instruments").get() as { c: number }).c,
  genres: (db.prepare("SELECT COUNT(*) as c FROM music_genres").get() as { c: number }).c,
  languages: (db.prepare("SELECT COUNT(*) as c FROM languages").get() as { c: number }).c,
  currencies: (db.prepare("SELECT COUNT(*) as c FROM currencies").get() as { c: number }).c,
  users: (db.prepare("SELECT COUNT(*) as c FROM users").get() as { c: number }).c,
};
console.log("TuneBridge reference catalogs ready (no dummy users seeded):", counts);
console.log("For development/staging QA accounts, run: npm run seed:qa");
