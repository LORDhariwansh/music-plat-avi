import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { SQLITE_MIGRATION_SQL } from "./migrations";
import { seedDatabase } from "./seed";

let cachedDb: DatabaseSync | null = null;

export function getDbPath(): string {
  const defaultPath = process.env.VERCEL ? "/tmp/tunebridge.db" : "./data/tunebridge.db";
  const configured = process.env.SQLITE_DB_PATH || defaultPath;
  return path.isAbsolute(configured)
    ? configured
    : path.join(process.cwd(), configured);
}

export function getDb(): DatabaseSync {
  if (cachedDb) return cachedDb;

  const dbPath = getDbPath();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA busy_timeout = 5000;");

  db.exec(SQLITE_MIGRATION_SQL);

  const migRow = db
    .prepare("SELECT version FROM schema_migrations WHERE version = ?")
    .get("0001_initial") as { version: string } | undefined;

  if (!migRow) {
    db.prepare("INSERT INTO schema_migrations (version) VALUES (?)").run(
      "0001_initial"
    );
  }

  const userCount = db
    .prepare("SELECT COUNT(*) as cnt FROM users")
    .get() as { cnt: number };

  if (userCount.cnt === 0) {
    seedDatabase(db);
  }

  cachedDb = db;
  return db;
}

export function runInTransaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn(db);
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function newId(prefix?: string): string {
  const id = crypto.randomUUID();
  return prefix ? `${prefix}_${id.slice(0, 12)}` : id;
}
