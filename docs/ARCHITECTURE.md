# TuneBridge — Product Architecture & Roadmap

## 1. System Overview
TuneBridge is a configurable global live music-learning marketplace built with Next.js App Router (React 19, TypeScript, Tailwind CSS v4) and a modular server layer that separates domain logic from external infrastructure providers.

### Dual-Database Architecture
- **Production Target:** Canonical PostgreSQL + Supabase Auth & Row Level Security schema in `supabase/migrations/0001_initial_schema.sql` and `0002_rls_and_indexes.sql`.
- **Runnable Local Runtime:** Zero-config relational SQLite engine powered by Node 24's built-in `node:sqlite` (`DatabaseSync`) with `PRAGMA foreign_keys = ON`, `WAL` mode, versioned SQL migrations, transactional demo eligibility checks, and realistic global seed data.

## 2. Role-Based Architecture & User Journeys
| Role | Primary Entry | Core Capabilities |
| --- | --- | --- |
| **Student** | `/onboarding`, `/teachers`, `/student` | Discovery & side-by-side comparison, 3-day/1-free-demo policy, booking & payments, dark-theme live classroom, real-time chords, AI lesson summaries, homework recording uploads, progress charts, reviews, data export/delete |
| **Teacher Applicant** | `/apply-teacher` | 14-field application submission, qualification document upload, live status tracker across 5 vetting stages |
| **Approved Teacher** | `/teacher`, `/classroom/[roomId]` | Marketplace profile & pricing, availability slots, private & group class creation, live studio with hybrid MIDI/Audio/Manual chord engine, PDF/materials sharing, attendance, earnings/payouts, AI report review & approval |
| **Administrator** | `/admin` | Platform analytics, application queue, interview scheduling & 6-criterion video rubric, document verification, demo/commission policy configuration, multi-currency & tax settings, refunds/disputes, coupons, review moderation, payouts, audit logs |

## 3. Swappable Provider Abstractions (`src/lib/providers/`)
- **Video (`video.ts`):** `LiveKit` HS256 JWT token issuer + `Agora` adapter interface + `Sandbox Studio` mode (`getUserMedia` + real multi-tab SSE data/signaling channel).
- **Payments (`payments.ts`):** `Stripe Connect` + `Razorpay` webhook HMAC-SHA256 verification adapters + dev-only `Sandbox Payment Gateway` (guarded by server env, enforces idempotency keys, webhook event deduplication, commission splits, and zero raw card storage).
- **AI (`ai.ts`):** `OpenAI` / `Gemini` provider interfaces + deterministic **Evidence-Based Engine** that builds summaries, practice plans, flashcards, and quizzes strictly from persisted room `chord_events`, `detected_musical_notes`, bookmarks, and teacher notes.
- **Notifications (`notifications.ts`):** Persisted in-app notifications + `Resend`/console Email adapter + extensible hooks for WhatsApp, SMS, and Web Push.

## 4. Real-Time Music Learning Pipeline (`src/lib/music/`)
1. **Web MIDI Input (`midi.ts`):** Parses `note_on`/`note_off` events from USB/Bluetooth controllers (confidence ~98%).
2. **Web Audio Acoustic Analysis (`audioAnalysis.ts`):** Real microphone chromagram + autocorrelation pitch estimation; suppresses misleading labels below confidence threshold (`< 0.62`).
3. **Manual Override & Chord Pad:** Reliable teacher-controlled fallback and override lock with Web Audio synthesized playback preview.
4. **Synchronization:** All accepted events persist to `chord_events` & `detected_musical_notes` and fan out via Server-Sent Events (`/api/classroom/[roomId]/stream`) to every participant in private or group rooms.

## 5. Development Phases Delivered
- **Phase 1 (MVP):** Auth, RBAC, teacher application & admin interview/approval, marketplace, booking, server-side 3-day / 1-free-demo policy, payment/webhook/commission ledger, private & group video classroom, notifications, dashboards.
- **Phase 2 (Music Interaction):** Web MIDI integration, Web Audio acoustic analysis, interactive piano & guitar/ukulele/bass fretboard, chord library & progression visualizer, digital sheet staff, shared whiteboard, metronome, chromatic tuner, lesson bookmarks, evidence-based AI lesson reports with teacher review.
- **Phase 3 (Advanced Learning Architecture):** Practice recording submission & teacher scoring, progress analytics & streaks, flashcards & quizzes, course catalog foundations, multi-language i18n dictionary architecture, multi-currency & regional tax ledger, GDPR-ready data export & deletion.
