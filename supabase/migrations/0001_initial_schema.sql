-- ==============================================================================
-- TuneBridge — Canonical PostgreSQL / Supabase Initial Schema
-- Covers all 35+ relational entities required for production deployment.
-- Pair with 0002_rls_and_indexes.sql for indexes and Row Level Security.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA extensions;

-- ---------- ENUM TYPES ----------
CREATE TYPE user_role AS ENUM ('student', 'teacher_applicant', 'teacher', 'admin');
CREATE TYPE application_status AS ENUM (
  'submitted',
  'documents_under_review',
  'interview_scheduled',
  'interview_completed',
  'approved',
  'rejected',
  'resubmission_requested'
);
CREATE TYPE booking_status AS ENUM (
  'pending_payment',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'refunded',
  'no_show'
);
CREATE TYPE class_mode AS ENUM ('private', 'group', 'interview');
CREATE TYPE payment_status AS ENUM ('pending', 'authorized', 'succeeded', 'failed', 'refunded', 'partially_refunded', 'disputed');
CREATE TYPE payment_purpose AS ENUM ('demo', 'single_lesson', 'group_pass', 'package', 'subscription');
CREATE TYPE payout_status AS ENUM ('pending', 'processing', 'paid', 'held', 'failed');
CREATE TYPE chord_source AS ENUM ('midi', 'audio_ai', 'manual', 'override');
CREATE TYPE summary_status AS ENUM ('draft', 'pending_teacher_review', 'approved_shared');
CREATE TYPE dispute_status AS ENUM ('open', 'investigating', 'resolved', 'dismissed');

-- ---------- REFERENCE CATALOGS ----------
CREATE TABLE instruments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  chord_engine_support TEXT NOT NULL DEFAULT 'planned' CHECK (chord_engine_support IN ('full', 'beta', 'planned')),
  icon_key TEXT NOT NULL DEFAULT 'music-notes',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE music_genres (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE languages (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  native_name TEXT NOT NULL,
  is_ui_supported BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE currencies (
  code TEXT PRIMARY KEY,
  symbol TEXT NOT NULL,
  name TEXT NOT NULL,
  fx_rate_to_usd NUMERIC(14, 6) NOT NULL DEFAULT 1.0,
  tax_label TEXT NOT NULL DEFAULT 'Tax',
  default_tax_pct NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- IDENTITY & AUTH ----------
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  normalized_email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  oauth_provider TEXT,
  oauth_subject TEXT,
  full_name TEXT NOT NULL,
  phone_e164 TEXT,
  phone_hash TEXT,
  country_code CHAR(2) NOT NULL DEFAULT 'US',
  timezone TEXT NOT NULL DEFAULT 'UTC',
  preferred_locale TEXT NOT NULL DEFAULT 'en' REFERENCES languages(code),
  preferred_currency TEXT NOT NULL DEFAULT 'USD' REFERENCES currencies(code),
  role user_role NOT NULL DEFAULT 'student',
  avatar_url TEXT,
  is_suspended BOOLEAN NOT NULL DEFAULT FALSE,
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_agent TEXT,
  ip_hash TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- STUDENT PROFILES ----------
CREATE TABLE student_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  preferred_instruments JSONB NOT NULL DEFAULT '[]'::jsonb,
  skill_level TEXT NOT NULL DEFAULT 'beginner' CHECK (skill_level IN ('beginner', 'intermediate', 'advanced')),
  preferred_genres JSONB NOT NULL DEFAULT '[]'::jsonb,
  preferred_languages JSONB NOT NULL DEFAULT '["en"]'::jsonb,
  learning_goals TEXT NOT NULL DEFAULT '',
  preferred_timings TEXT NOT NULL DEFAULT '',
  weekly_practice_goal_mins INT NOT NULL DEFAULT 180 CHECK (weekly_practice_goal_mins >= 0),
  streak_days INT NOT NULL DEFAULT 0,
  total_practice_mins INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- TEACHER PROFILES, APPLICATIONS & VETTING ----------
CREATE TABLE teacher_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  headline TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  country_code CHAR(2) NOT NULL DEFAULT 'US',
  timezone TEXT NOT NULL DEFAULT 'UTC',
  photo_url TEXT,
  intro_video_url TEXT,
  instruments JSONB NOT NULL DEFAULT '[]'::jsonb,
  genres JSONB NOT NULL DEFAULT '[]'::jsonb,
  languages JSONB NOT NULL DEFAULT '["en"]'::jsonb,
  skill_levels_taught JSONB NOT NULL DEFAULT '["beginner","intermediate","advanced"]'::jsonb,
  experience_years INT NOT NULL DEFAULT 1,
  teaching_format TEXT NOT NULL DEFAULT 'both' CHECK (teaching_format IN ('private', 'group', 'both')),
  currency TEXT NOT NULL DEFAULT 'USD' REFERENCES currencies(code),
  hourly_rate_cents INT NOT NULL DEFAULT 4000 CHECK (hourly_rate_cents >= 0),
  demo_price_cents INT NOT NULL DEFAULT 1500 CHECK (demo_price_cents >= 0),
  max_group_size INT NOT NULL DEFAULT 8 CHECK (max_group_size BETWEEN 2 AND 50),
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  avg_rating NUMERIC(3, 2) NOT NULL DEFAULT 0,
  review_count INT NOT NULL DEFAULT 0,
  total_students INT NOT NULL DEFAULT 0,
  total_lessons_taught INT NOT NULL DEFAULT 0,
  response_time_label TEXT NOT NULL DEFAULT 'Under 2 hrs',
  stripe_connect_account_id TEXT,
  razorpay_account_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE teacher_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status application_status NOT NULL DEFAULT 'submitted',
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone_e164 TEXT NOT NULL,
  country_code CHAR(2) NOT NULL,
  timezone TEXT NOT NULL,
  photo_file_id TEXT,
  intro_video_url TEXT,
  instruments JSONB NOT NULL DEFAULT '[]'::jsonb,
  genres JSONB NOT NULL DEFAULT '[]'::jsonb,
  experience_years INT NOT NULL,
  certifications_summary TEXT NOT NULL DEFAULT '',
  languages JSONB NOT NULL DEFAULT '[]'::jsonb,
  portfolio_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  preferred_format TEXT NOT NULL DEFAULT 'both' CHECK (preferred_format IN ('private', 'group', 'both')),
  expected_hourly_rate_cents INT NOT NULL CHECK (expected_hourly_rate_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'USD' REFERENCES currencies(code),
  bio TEXT NOT NULL DEFAULT '',
  admin_notes TEXT NOT NULL DEFAULT '',
  decision_reason TEXT,
  reviewed_by UUID REFERENCES users(id),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE teacher_qualifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  application_id UUID REFERENCES teacher_applications(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  institution TEXT NOT NULL,
  year_awarded INT,
  document_storage_key TEXT,
  document_original_name TEXT,
  verified_status TEXT NOT NULL DEFAULT 'pending' CHECK (verified_status IN ('pending', 'verified', 'rejected')),
  verified_by UUID REFERENCES users(id),
  verified_at TIMESTAMPTZ
);

CREATE TABLE teacher_interviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES teacher_applications(id) ON DELETE CASCADE,
  interviewer_id UUID NOT NULL REFERENCES users(id),
  room_id TEXT NOT NULL UNIQUE,
  scheduled_start_utc TIMESTAMPTZ NOT NULL,
  duration_mins INT NOT NULL DEFAULT 30,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled', 'no_show')),
  score_instrument_proficiency INT CHECK (score_instrument_proficiency BETWEEN 1 AND 5),
  score_teaching_ability INT CHECK (score_teaching_ability BETWEEN 1 AND 5),
  score_communication INT CHECK (score_communication BETWEEN 1 AND 5),
  score_musical_knowledge INT CHECK (score_musical_knowledge BETWEEN 1 AND 5),
  score_professionalism INT CHECK (score_professionalism BETWEEN 1 AND 5),
  score_technical_readiness INT CHECK (score_technical_readiness BETWEEN 1 AND 5),
  overall_notes TEXT NOT NULL DEFAULT '',
  recommendation TEXT CHECK (recommendation IN ('approve', 'reject', 'resubmission_requested')),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE teacher_verification_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  verification_type TEXT NOT NULL CHECK (verification_type IN ('identity', 'credential', 'audition', 'background')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'verified', 'failed')),
  evidence_key TEXT,
  verified_by UUID REFERENCES users(id),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- SCHEDULING, MARKETPLACE & CLASSES ----------
CREATE TABLE teacher_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES teacher_profiles(user_id) ON DELETE CASCADE,
  day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time_local TEXT NOT NULL, -- HH:MM in teacher's timezone
  end_time_local TEXT NOT NULL,   -- HH:MM in teacher's timezone
  timezone TEXT NOT NULL,
  slot_duration_mins INT NOT NULL DEFAULT 60 CHECK (slot_duration_mins IN (30, 45, 60, 90)),
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE student_shortlists (
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES teacher_profiles(user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, teacher_id)
);

CREATE TABLE packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID REFERENCES teacher_profiles(user_id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL CHECK (kind IN ('multi_class_pack', 'monthly_subscription', 'group_pass')),
  credits_count INT NOT NULL DEFAULT 4,
  price_cents INT NOT NULL CHECK (price_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'USD' REFERENCES currencies(code),
  billing_interval TEXT CHECK (billing_interval IN ('one_time', 'month')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE group_classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES teacher_profiles(user_id) ON DELETE CASCADE,
  room_id TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  instrument TEXT NOT NULL,
  skill_level TEXT NOT NULL CHECK (skill_level IN ('beginner', 'intermediate', 'advanced', 'all')),
  genre TEXT NOT NULL DEFAULT 'General',
  language TEXT NOT NULL DEFAULT 'en',
  scheduled_start_utc TIMESTAMPTZ NOT NULL,
  duration_mins INT NOT NULL DEFAULT 60,
  max_students INT NOT NULL DEFAULT 8 CHECK (max_students BETWEEN 2 AND 50),
  price_cents INT NOT NULL CHECK (price_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'USD' REFERENCES currencies(code),
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE class_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id TEXT NOT NULL UNIQUE,
  mode class_mode NOT NULL DEFAULT 'private',
  teacher_id UUID NOT NULL REFERENCES teacher_profiles(user_id),
  student_id UUID NOT NULL REFERENCES users(id),
  group_class_id UUID REFERENCES group_classes(id) ON DELETE SET NULL,
  instrument TEXT NOT NULL,
  title TEXT NOT NULL,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  is_free_demo BOOLEAN NOT NULL DEFAULT FALSE,
  scheduled_start_utc TIMESTAMPTZ NOT NULL,
  duration_mins INT NOT NULL DEFAULT 60,
  student_timezone TEXT NOT NULL,
  teacher_timezone TEXT NOT NULL,
  status booking_status NOT NULL DEFAULT 'pending_payment',
  price_cents INT NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD' REFERENCES currencies(code),
  idempotency_key TEXT UNIQUE,
  meeting_provider TEXT NOT NULL DEFAULT 'sandbox',
  cancellation_reason TEXT,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE class_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_in_room TEXT NOT NULL CHECK (role_in_room IN ('host', 'student', 'observer', 'interviewer', 'candidate')),
  admission_status TEXT NOT NULL DEFAULT 'admitted' CHECK (admission_status IN ('waiting', 'admitted', 'removed')),
  hand_raised BOOLEAN NOT NULL DEFAULT FALSE,
  is_muted_by_host BOOLEAN NOT NULL DEFAULT FALSE,
  joined_at TIMESTAMPTZ,
  left_at TIMESTAMPTZ,
  UNIQUE (room_id, user_id)
);

CREATE TABLE class_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  first_joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  total_seconds INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'late', 'absent')),
  UNIQUE (room_id, user_id)
);

CREATE TABLE recording_consents (
  room_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  consented BOOLEAN NOT NULL DEFAULT FALSE,
  region_code TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);

-- ---------- DEMO POLICY, PAYMENTS, COMMISSIONS & PAYOUTS ----------
CREATE TABLE demo_policies (
  id TEXT PRIMARY KEY DEFAULT 'global',
  trial_window_days INT NOT NULL DEFAULT 3 CHECK (trial_window_days >= 0),
  free_demo_limit INT NOT NULL DEFAULT 1 CHECK (free_demo_limit >= 0),
  platform_commission_pct NUMERIC(5, 2) NOT NULL DEFAULT 18.00 CHECK (platform_commission_pct BETWEEN 0 AND 50),
  enforce_identity_fingerprint BOOLEAN NOT NULL DEFAULT TRUE,
  default_currency TEXT NOT NULL DEFAULT 'USD' REFERENCES currencies(code),
  max_global_group_size INT NOT NULL DEFAULT 25,
  allow_recording_by_default BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by UUID REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE trial_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  free_demos_allowed INT NOT NULL DEFAULT 1,
  free_demos_used INT NOT NULL DEFAULT 0,
  identity_fingerprint TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'exhausted', 'expired', 'flagged'))
);

CREATE TABLE demo_eligibility (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  normalized_email TEXT NOT NULL,
  phone_hash TEXT,
  device_ip_hash TEXT,
  booking_id UUID REFERENCES class_bookings(id) ON DELETE SET NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_blocked_duplicate BOOLEAN NOT NULL DEFAULT FALSE,
  block_reason TEXT
);

CREATE TABLE coupons (
  code TEXT PRIMARY KEY,
  description TEXT NOT NULL DEFAULT '',
  discount_pct NUMERIC(5, 2) CHECK (discount_pct BETWEEN 1 AND 100),
  discount_flat_cents INT,
  currency TEXT NOT NULL DEFAULT 'USD' REFERENCES currencies(code),
  max_redemptions INT NOT NULL DEFAULT 100,
  redemptions_used INT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT NOT NULL UNIQUE,
  student_id UUID NOT NULL REFERENCES users(id),
  teacher_id UUID REFERENCES teacher_profiles(user_id),
  booking_id UUID REFERENCES class_bookings(id) ON DELETE SET NULL,
  package_id UUID REFERENCES packages(id) ON DELETE SET NULL,
  purpose payment_purpose NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('stripe', 'razorpay', 'sandbox', 'free_trial')),
  provider_payment_id TEXT,
  subtotal_cents INT NOT NULL CHECK (subtotal_cents >= 0),
  discount_cents INT NOT NULL DEFAULT 0,
  tax_cents INT NOT NULL DEFAULT 0,
  total_cents INT NOT NULL CHECK (total_cents >= 0),
  currency TEXT NOT NULL REFERENCES currencies(code),
  coupon_code TEXT REFERENCES coupons(code),
  status payment_status NOT NULL DEFAULT 'pending',
  failure_reason TEXT,
  confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE payment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID REFERENCES payments(id) ON DELETE SET NULL,
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  signature_verified BOOLEAN NOT NULL DEFAULT FALSE,
  payload_json JSONB NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE platform_commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL UNIQUE REFERENCES payments(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES teacher_profiles(user_id),
  gross_cents INT NOT NULL,
  commission_pct NUMERIC(5, 2) NOT NULL,
  commission_cents INT NOT NULL,
  teacher_net_cents INT NOT NULL,
  currency TEXT NOT NULL REFERENCES currencies(code),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES payments(id),
  booking_id UUID REFERENCES class_bookings(id),
  amount_cents INT NOT NULL CHECK (amount_cents >= 0),
  currency TEXT NOT NULL REFERENCES currencies(code),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processed' CHECK (status IN ('requested', 'processed', 'rejected')),
  processed_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE teacher_payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES teacher_profiles(user_id),
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  amount_cents INT NOT NULL CHECK (amount_cents >= 0),
  currency TEXT NOT NULL REFERENCES currencies(code),
  provider TEXT NOT NULL DEFAULT 'stripe_connect',
  transfer_ref TEXT,
  status payout_status NOT NULL DEFAULT 'pending',
  approved_by UUID REFERENCES users(id),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  package_id UUID NOT NULL REFERENCES packages(id),
  teacher_id UUID REFERENCES teacher_profiles(user_id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'cancelled', 'past_due')),
  credits_remaining INT NOT NULL DEFAULT 0,
  current_period_end TIMESTAMPTZ,
  provider_subscription_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- REAL-TIME MUSIC LEARNING & CLASSROOM ----------
CREATE TABLE chord_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id TEXT NOT NULL,
  teacher_id UUID REFERENCES users(id),
  chord_symbol TEXT NOT NULL,
  root_note TEXT NOT NULL,
  quality TEXT NOT NULL,
  instrument TEXT NOT NULL,
  notes_json JSONB NOT NULL,
  confidence NUMERIC(4, 3) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  source chord_source NOT NULL,
  bar_number INT,
  timestamp_sec INT NOT NULL DEFAULT 0,
  is_override BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE detected_musical_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id TEXT NOT NULL,
  chord_event_id UUID REFERENCES chord_events(id) ON DELETE CASCADE,
  midi_note INT NOT NULL CHECK (midi_note BETWEEN 0 AND 127),
  note_name TEXT NOT NULL,
  frequency_hz NUMERIC(8, 2),
  velocity INT DEFAULT 80,
  confidence NUMERIC(4, 3) NOT NULL DEFAULT 1.0,
  source chord_source NOT NULL,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE classroom_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id TEXT NOT NULL,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender_name TEXT NOT NULL,
  sender_role TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE lesson_bookmarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES users(id),
  label TEXT NOT NULL,
  timestamp_sec INT NOT NULL DEFAULT 0,
  chord_symbol TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE whiteboard_strokes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id TEXT NOT NULL,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  stroke_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- COURSES, MATERIALS, SUMMARIES, HOMEWORK & PROGRESS ----------
CREATE TABLE courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES teacher_profiles(user_id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  instrument TEXT NOT NULL,
  skill_level TEXT NOT NULL,
  lessons_count INT NOT NULL DEFAULT 6,
  price_cents INT NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD' REFERENCES currencies(code),
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE lesson_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES teacher_profiles(user_id) ON DELETE CASCADE,
  room_id TEXT,
  course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  material_type TEXT NOT NULL CHECK (material_type IN ('pdf', 'sheet_music', 'audio', 'exercise', 'link')),
  storage_key TEXT,
  original_filename TEXT,
  external_url TEXT,
  is_downloadable BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE lesson_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id TEXT NOT NULL UNIQUE,
  booking_id UUID REFERENCES class_bookings(id) ON DELETE SET NULL,
  teacher_id UUID NOT NULL REFERENCES teacher_profiles(user_id),
  student_id UUID REFERENCES users(id),
  instrument TEXT NOT NULL,
  lesson_date TIMESTAMPTZ NOT NULL,
  duration_mins INT NOT NULL,
  topics_covered JSONB NOT NULL DEFAULT '[]'::jsonb,
  theory_concepts JSONB NOT NULL DEFAULT '[]'::jsonb,
  chords_covered JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes_practised JSONB NOT NULL DEFAULT '[]'::jsonb,
  techniques JSONB NOT NULL DEFAULT '[]'::jsonb,
  exercises_completed JSONB NOT NULL DEFAULT '[]'::jsonb,
  teacher_comments TEXT NOT NULL DEFAULT '',
  areas_to_improve JSONB NOT NULL DEFAULT '[]'::jsonb,
  homework_plan JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommended_practice_mins INT NOT NULL DEFAULT 20,
  suggested_next_lesson TEXT NOT NULL DEFAULT '',
  flashcards_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  quiz_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  chapters_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  transcript_text TEXT,
  generation_source TEXT NOT NULL DEFAULT 'evidence_engine',
  status summary_status NOT NULL DEFAULT 'pending_teacher_review',
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE homework_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  summary_id UUID REFERENCES lesson_summaries(id) ON DELETE SET NULL,
  teacher_id UUID NOT NULL REFERENCES teacher_profiles(user_id),
  student_id UUID NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  instructions TEXT NOT NULL,
  target_bpm INT,
  target_chords JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommended_mins INT NOT NULL DEFAULT 15,
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned', 'submitted', 'reviewed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE practice_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  homework_id UUID NOT NULL REFERENCES homework_assignments(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notes TEXT NOT NULL DEFAULT '',
  duration_mins INT NOT NULL DEFAULT 15,
  media_storage_key TEXT,
  media_original_name TEXT,
  media_mime_type TEXT,
  teacher_feedback TEXT,
  score INT CHECK (score BETWEEN 1 AND 5),
  reviewed_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE progress_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recorded_on DATE NOT NULL DEFAULT CURRENT_DATE,
  practice_mins INT NOT NULL DEFAULT 0,
  chords_learned JSONB NOT NULL DEFAULT '[]'::jsonb,
  techniques_learned JSONB NOT NULL DEFAULT '[]'::jsonb,
  milestone_label TEXT,
  source TEXT NOT NULL DEFAULT 'lesson'
);

-- ---------- REVIEWS, NOTIFICATIONS, TRUST & AUDIT ----------
CREATE TABLE reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL UNIQUE REFERENCES class_bookings(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES teacher_profiles(user_id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  moderated_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app', 'email', 'whatsapp', 'sms', 'push')),
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link_url TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE reports_and_disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES users(id),
  target_user_id UUID REFERENCES users(id),
  booking_id UUID REFERENCES class_bookings(id),
  category TEXT NOT NULL CHECK (category IN ('conduct', 'payment_dispute', 'refund_request', 'no_show', 'abuse', 'other')),
  description TEXT NOT NULL,
  status dispute_status NOT NULL DEFAULT 'open',
  resolution_notes TEXT,
  resolved_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE stored_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('qualification', 'photo', 'material', 'practice_submission')),
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  disk_filename TEXT NOT NULL,
  storage_bucket TEXT,
  storage_path TEXT,
  is_private BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
