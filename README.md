# TuneBridge — Global Live Music Learning Marketplace

Configurable, full-stack live music education platform connecting auditioned music educators with global students through interactive HD classrooms, real-time hybrid chord detection, and evidence-grounded AI lesson summaries.

> Brand name is configurable via `NEXT_PUBLIC_BRAND_NAME` in `.env.local` (see `src/lib/config/brand.ts`).

## Quick Start (Local Development)

**Prerequisites:** Node.js 22+ (tested on Node 24.18.1 with built-in `node:sqlite`).

```bash
npm install
cp .env.example .env.local   # Optional: runs cleanly in Sandbox Mode without external keys
npm run db:seed              # Initializes ./data/tunebridge.db and seeds realistic global data
npm run dev                  # Starts http://localhost:3000
```

### Development Demo Accounts (Non-Production Only)
Password for all seeded accounts: `TuneBridge2026!` (or click quick sign-in buttons on `/auth/login` when `ENABLE_DEV_DEMO_ACCOUNTS=true`):

| Role | Email | Notes |
| --- | --- | --- |
| Student (Free Demo Eligible) | `maya@example.com` | 3-day trial active, 0/1 free demo used |
| Student (Trial Exhausted) | `kenji@example.com` | 1/1 free demo used — next demo requires payment |
| Teacher (Guitar) | `marcus.cole@tunebridge.io` | Verified, Nashville (`USD`), live studio room `room_studio_live_01` |
| Teacher (Piano) | `elena.rossi@tunebridge.io` | Verified, Berlin (`EUR`) |
| Teacher Applicant | `lukas.berger@example.com` | Scheduled audition interview (`room_interview_lukas_01`) |
| Administrator | `admin@tunebridge.io` | Full vetting, policy, finance & audit log console |

## Production Architecture & External Integrations

TuneBridge separates core business logic from external vendors inside `src/lib/providers/`:

1. **PostgreSQL & Supabase Migrations (`supabase/migrations/`)**
   - `0001_initial_schema.sql`: Canonical schema covering 35+ relational tables (`users`, `teacher_applications`, `teacher_interviews`, `class_bookings`, `group_classes`, `demo_policies`, `demo_eligibility`, `trial_records`, `payments`, `payment_events`, `platform_commissions`, `teacher_payouts`, `chord_events`, `detected_musical_notes`, `lesson_summaries`, `homework_assignments`, `practice_submissions`, `progress_records`, `reviews`, `notifications`, `reports_and_disputes`, `audit_logs`, etc.).
   - `0002_rls_and_indexes.sql`: Performance indexes and strict Supabase Row Level Security policies.
   - Local runtime uses Node 24 built-in `node:sqlite` (`WAL` mode + `PRAGMA foreign_keys = ON`) mirroring the exact schema.
2. **Live Video Infrastructure (`src/lib/providers/video.ts`)**
   - Set `VIDEO_PROVIDER=livekit`, `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` to issue signed HS256 LiveKit room JWTs.
   - Without keys, **Studio Sandbox Mode** provides real browser `getUserMedia` video/audio/screen-share plus real multi-tab **SSE** data-channel sync (`/api/classroom/[roomId]/stream`) for chords, chat, whiteboard strokes, bookmarks, hand raises, and host controls.
3. **Payments & Webhooks (`src/lib/providers/payments.ts`)**
   - Adapters for **Stripe Connect** and **Razorpay** with HMAC-SHA256 webhook verification (`/api/payments/webhook/[provider]`).
   - Sandbox payments are restricted to non-production unless `ALLOW_SANDBOX_PAYMENTS=true`.
   - Never stores raw card data. Releases bookings **only** upon verified settlement event, with strict `idempotency_key` deduplication and automatic platform commission splits.
4. **AI Lesson Assistant (`src/lib/providers/ai.ts`)**
   - Supports OpenAI (`OPENAI_API_KEY`) or the deterministic **Evidence-Based Engine** that builds lesson summaries, homework plans, flashcards, and quizzes strictly from persisted `chord_events`, `detected_musical_notes`, bookmarks, and teacher comments — never inventing chords. Held for teacher review (`pending_teacher_review`) before students can view.
5. **Notifications & Localization**
   - `src/lib/providers/notifications.ts`: Persisted in-app notifications + `Resend` / console email adapter + hooks for WhatsApp/SMS/Push.
   - `src/lib/i18n/index.ts`: Central dictionary system (`en`, `es`, `de`, `ja`, `hi`) with currency conversion, regional tax labels, and timezone conversion via `Intl`.

## Real-Time Music Engine (`src/lib/music/`)
- `theory.ts`: Chord templates (major, minor, 7th, maj7, m7, sus, add9, dim, aug, 6, 9, power), authentic guitar & ukulele fingerings, fretboard/piano note mapping, ranked chord recognition.
- `midi.ts`: Browser Web MIDI API controller listener (~98% confidence).
- `audioAnalysis.ts`: Autocorrelation pitch detector (chromatic tuner) + spectrum chromagram chord estimator with confidence gate (`>= 0.62`) so low-confidence audio never emits misleading chord labels.
- `audioSynth.ts`: Web Audio API chord, piano/guitar pluck, metronome click, and A4 reference-tone synthesizer.

## Key Routes
- `/` — Marketing landing page with playable interactive live chord preview
- `/teachers` — Searchable global marketplace (10 filters, shortlisting, 3-way compare, group workshops)
- `/teachers/[id]` — Verified teacher profile, intro video, timezone-converted booking & payment checkout
- `/onboarding` — 4-step student learning profile wizard
- `/apply-teacher` — 14-field instructor application with private credential upload & 5-stage tracker
- `/classroom/[roomId]` — Dark-theme interactive live studio (video, MIDI/audio/manual chords, piano/guitar/ukulele/bass, sheet staff, whiteboard, metronome, tuner, host controls)
- `/classroom/[roomId]/report` — Post-class evidence-based AI report review, flashcards & quiz
- `/student` — Student dashboard (bookings, progress chart, homework recording upload, summaries, billing, GDPR export/delete)
- `/teacher` — Teacher dashboard (private/group class creators, availability, grading, earnings & payouts)
- `/admin` — Admin command center (vetting queue, 6-criterion interview rubric, demo/commission/tax policies, refunds, payouts, moderation, audit logs)

## Verification

```bash
npm run typecheck
npm run build
npm run start        # in terminal 1
npm run test:e2e     # in terminal 2 — exercises Scenarios 1–10 against live server
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for architecture details and roadmap.
