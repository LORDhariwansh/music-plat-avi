export const SQLITE_MIGRATION_SQL = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS instruments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  chord_engine_support TEXT NOT NULL DEFAULT 'planned',
  icon_key TEXT NOT NULL DEFAULT 'music-notes'
);

CREATE TABLE IF NOT EXISTS music_genres (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS languages (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  native_name TEXT NOT NULL,
  is_ui_supported INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS currencies (
  code TEXT PRIMARY KEY,
  symbol TEXT NOT NULL,
  name TEXT NOT NULL,
  fx_rate_to_usd REAL NOT NULL DEFAULT 1.0,
  tax_label TEXT NOT NULL DEFAULT 'Tax',
  default_tax_pct REAL NOT NULL DEFAULT 0.0,
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  normalized_email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  oauth_provider TEXT,
  oauth_subject TEXT,
  full_name TEXT NOT NULL,
  phone_e164 TEXT,
  phone_hash TEXT,
  country_code TEXT NOT NULL DEFAULT 'US',
  timezone TEXT NOT NULL DEFAULT 'UTC',
  preferred_locale TEXT NOT NULL DEFAULT 'en',
  preferred_currency TEXT NOT NULL DEFAULT 'USD',
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'teacher_applicant', 'teacher', 'admin')),
  avatar_url TEXT,
  is_suspended INTEGER NOT NULL DEFAULT 0,
  onboarding_completed INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_agent TEXT,
  ip_hash TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS student_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  preferred_instruments TEXT NOT NULL DEFAULT '[]',
  skill_level TEXT NOT NULL DEFAULT 'beginner',
  preferred_genres TEXT NOT NULL DEFAULT '[]',
  preferred_languages TEXT NOT NULL DEFAULT '["en"]',
  learning_goals TEXT NOT NULL DEFAULT '',
  preferred_timings TEXT NOT NULL DEFAULT '',
  weekly_practice_goal_mins INTEGER NOT NULL DEFAULT 180,
  streak_days INTEGER NOT NULL DEFAULT 0,
  total_practice_mins INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS teacher_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  headline TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  country_code TEXT NOT NULL DEFAULT 'US',
  timezone TEXT NOT NULL DEFAULT 'UTC',
  photo_url TEXT,
  intro_video_url TEXT,
  instruments TEXT NOT NULL DEFAULT '[]',
  genres TEXT NOT NULL DEFAULT '[]',
  languages TEXT NOT NULL DEFAULT '["en"]',
  skill_levels_taught TEXT NOT NULL DEFAULT '["beginner","intermediate","advanced"]',
  experience_years INTEGER NOT NULL DEFAULT 1,
  teaching_format TEXT NOT NULL DEFAULT 'both',
  currency TEXT NOT NULL DEFAULT 'USD',
  hourly_rate_cents INTEGER NOT NULL DEFAULT 4500,
  demo_price_cents INTEGER NOT NULL DEFAULT 1500,
  max_group_size INTEGER NOT NULL DEFAULT 8,
  is_verified INTEGER NOT NULL DEFAULT 0,
  is_published INTEGER NOT NULL DEFAULT 0,
  avg_rating REAL NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  total_students INTEGER NOT NULL DEFAULT 0,
  total_lessons_taught INTEGER NOT NULL DEFAULT 0,
  response_time_label TEXT NOT NULL DEFAULT 'Under 2 hrs',
  stripe_connect_account_id TEXT,
  razorpay_account_id TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS teacher_applications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN (
    'submitted', 'documents_under_review', 'interview_scheduled',
    'interview_completed', 'approved', 'rejected', 'resubmission_requested'
  )),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone_e164 TEXT NOT NULL,
  country_code TEXT NOT NULL,
  timezone TEXT NOT NULL,
  photo_file_id TEXT,
  intro_video_url TEXT,
  instruments TEXT NOT NULL DEFAULT '[]',
  genres TEXT NOT NULL DEFAULT '[]',
  experience_years INTEGER NOT NULL DEFAULT 1,
  certifications_summary TEXT NOT NULL DEFAULT '',
  languages TEXT NOT NULL DEFAULT '["en"]',
  portfolio_links TEXT NOT NULL DEFAULT '[]',
  preferred_format TEXT NOT NULL DEFAULT 'both',
  expected_hourly_rate_cents INTEGER NOT NULL DEFAULT 4500,
  currency TEXT NOT NULL DEFAULT 'USD',
  bio TEXT NOT NULL DEFAULT '',
  admin_notes TEXT NOT NULL DEFAULT '',
  decision_reason TEXT,
  reviewed_by TEXT REFERENCES users(id),
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS teacher_qualifications (
  id TEXT PRIMARY KEY,
  teacher_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  application_id TEXT REFERENCES teacher_applications(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  institution TEXT NOT NULL,
  year_awarded INTEGER,
  document_storage_key TEXT,
  document_original_name TEXT,
  verified_status TEXT NOT NULL DEFAULT 'pending',
  verified_by TEXT REFERENCES users(id),
  verified_at TEXT
);

CREATE TABLE IF NOT EXISTS teacher_interviews (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES teacher_applications(id) ON DELETE CASCADE,
  interviewer_id TEXT NOT NULL REFERENCES users(id),
  room_id TEXT NOT NULL UNIQUE,
  scheduled_start_utc TEXT NOT NULL,
  duration_mins INTEGER NOT NULL DEFAULT 30,
  status TEXT NOT NULL DEFAULT 'scheduled',
  score_instrument_proficiency INTEGER,
  score_teaching_ability INTEGER,
  score_communication INTEGER,
  score_musical_knowledge INTEGER,
  score_professionalism INTEGER,
  score_technical_readiness INTEGER,
  overall_notes TEXT NOT NULL DEFAULT '',
  recommendation TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS teacher_verification_records (
  id TEXT PRIMARY KEY,
  teacher_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  verification_type TEXT NOT NULL,
  status TEXT NOT NULL,
  evidence_key TEXT,
  verified_by TEXT REFERENCES users(id),
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS teacher_availability (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES teacher_profiles(user_id) ON DELETE CASCADE,
  day_of_week INTEGER NOT NULL,
  start_time_local TEXT NOT NULL,
  end_time_local TEXT NOT NULL,
  timezone TEXT NOT NULL,
  slot_duration_mins INTEGER NOT NULL DEFAULT 60,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS student_shortlists (
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  teacher_id TEXT NOT NULL REFERENCES teacher_profiles(user_id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (student_id, teacher_id)
);

CREATE TABLE IF NOT EXISTS packages (
  id TEXT PRIMARY KEY,
  teacher_id TEXT REFERENCES teacher_profiles(user_id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL,
  credits_count INTEGER NOT NULL DEFAULT 4,
  price_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  billing_interval TEXT DEFAULT 'one_time',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS group_classes (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES teacher_profiles(user_id) ON DELETE CASCADE,
  room_id TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  instrument TEXT NOT NULL,
  skill_level TEXT NOT NULL DEFAULT 'all',
  genre TEXT NOT NULL DEFAULT 'General',
  language TEXT NOT NULL DEFAULT 'en',
  scheduled_start_utc TEXT NOT NULL,
  duration_mins INTEGER NOT NULL DEFAULT 60,
  max_students INTEGER NOT NULL DEFAULT 8,
  price_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL DEFAULT 'scheduled',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS class_bookings (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL UNIQUE,
  mode TEXT NOT NULL DEFAULT 'private',
  teacher_id TEXT NOT NULL REFERENCES teacher_profiles(user_id),
  student_id TEXT NOT NULL REFERENCES users(id),
  group_class_id TEXT REFERENCES group_classes(id) ON DELETE SET NULL,
  instrument TEXT NOT NULL,
  title TEXT NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 0,
  is_free_demo INTEGER NOT NULL DEFAULT 0,
  scheduled_start_utc TEXT NOT NULL,
  duration_mins INTEGER NOT NULL DEFAULT 60,
  student_timezone TEXT NOT NULL,
  teacher_timezone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_payment',
  price_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  idempotency_key TEXT UNIQUE,
  meeting_provider TEXT NOT NULL DEFAULT 'sandbox',
  cancellation_reason TEXT,
  started_at TEXT,
  ended_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS class_participants (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_in_room TEXT NOT NULL,
  admission_status TEXT NOT NULL DEFAULT 'admitted',
  hand_raised INTEGER NOT NULL DEFAULT 0,
  is_muted_by_host INTEGER NOT NULL DEFAULT 0,
  joined_at TEXT,
  left_at TEXT,
  UNIQUE (room_id, user_id)
);

CREATE TABLE IF NOT EXISTS class_attendance (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  first_joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  total_seconds INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'present',
  UNIQUE (room_id, user_id)
);

CREATE TABLE IF NOT EXISTS recording_consents (
  room_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  consented INTEGER NOT NULL DEFAULT 0,
  region_code TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (room_id, user_id)
);

CREATE TABLE IF NOT EXISTS demo_policies (
  id TEXT PRIMARY KEY DEFAULT 'global',
  trial_window_days INTEGER NOT NULL DEFAULT 3,
  free_demo_limit INTEGER NOT NULL DEFAULT 1,
  platform_commission_pct REAL NOT NULL DEFAULT 18.0,
  enforce_identity_fingerprint INTEGER NOT NULL DEFAULT 1,
  default_currency TEXT NOT NULL DEFAULT 'USD',
  max_global_group_size INTEGER NOT NULL DEFAULT 25,
  allow_recording_by_default INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT REFERENCES users(id),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS trial_records (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  started_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  free_demos_allowed INTEGER NOT NULL DEFAULT 1,
  free_demos_used INTEGER NOT NULL DEFAULT 0,
  identity_fingerprint TEXT,
  status TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS demo_eligibility (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  normalized_email TEXT NOT NULL,
  phone_hash TEXT,
  device_ip_hash TEXT,
  booking_id TEXT REFERENCES class_bookings(id) ON DELETE SET NULL,
  claimed_at TEXT NOT NULL DEFAULT (datetime('now')),
  is_blocked_duplicate INTEGER NOT NULL DEFAULT 0,
  block_reason TEXT
);

CREATE TABLE IF NOT EXISTS coupons (
  code TEXT PRIMARY KEY,
  description TEXT NOT NULL DEFAULT '',
  discount_pct REAL,
  discount_flat_cents INTEGER,
  currency TEXT NOT NULL DEFAULT 'USD',
  max_redemptions INTEGER NOT NULL DEFAULT 100,
  redemptions_used INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  student_id TEXT NOT NULL REFERENCES users(id),
  teacher_id TEXT REFERENCES teacher_profiles(user_id),
  booking_id TEXT REFERENCES class_bookings(id) ON DELETE SET NULL,
  package_id TEXT REFERENCES packages(id) ON DELETE SET NULL,
  purpose TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_payment_id TEXT,
  subtotal_cents INTEGER NOT NULL DEFAULT 0,
  discount_cents INTEGER NOT NULL DEFAULT 0,
  tax_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  coupon_code TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  failure_reason TEXT,
  confirmed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payment_events (
  id TEXT PRIMARY KEY,
  payment_id TEXT REFERENCES payments(id) ON DELETE SET NULL,
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  signature_verified INTEGER NOT NULL DEFAULT 0,
  payload_json TEXT NOT NULL,
  processed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS platform_commissions (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL UNIQUE REFERENCES payments(id) ON DELETE CASCADE,
  teacher_id TEXT NOT NULL REFERENCES teacher_profiles(user_id),
  gross_cents INTEGER NOT NULL,
  commission_pct REAL NOT NULL,
  commission_cents INTEGER NOT NULL,
  teacher_net_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS refunds (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL REFERENCES payments(id),
  booking_id TEXT REFERENCES class_bookings(id),
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processed',
  processed_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS teacher_payouts (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES teacher_profiles(user_id),
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  provider TEXT NOT NULL DEFAULT 'stripe_connect',
  transfer_ref TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  approved_by TEXT REFERENCES users(id),
  paid_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  package_id TEXT NOT NULL REFERENCES packages(id),
  teacher_id TEXT REFERENCES teacher_profiles(user_id),
  status TEXT NOT NULL DEFAULT 'active',
  credits_remaining INTEGER NOT NULL DEFAULT 0,
  current_period_end TEXT,
  provider_subscription_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS chord_events (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  teacher_id TEXT REFERENCES users(id),
  chord_symbol TEXT NOT NULL,
  root_note TEXT NOT NULL,
  quality TEXT NOT NULL,
  instrument TEXT NOT NULL,
  notes_json TEXT NOT NULL,
  confidence REAL NOT NULL DEFAULT 1.0,
  source TEXT NOT NULL,
  bar_number INTEGER,
  timestamp_sec INTEGER NOT NULL DEFAULT 0,
  is_override INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS detected_musical_notes (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  chord_event_id TEXT REFERENCES chord_events(id) ON DELETE CASCADE,
  midi_note INTEGER NOT NULL,
  note_name TEXT NOT NULL,
  frequency_hz REAL,
  velocity INTEGER DEFAULT 80,
  confidence REAL NOT NULL DEFAULT 1.0,
  source TEXT NOT NULL,
  detected_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS classroom_messages (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender_name TEXT NOT NULL,
  sender_role TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lesson_bookmarks (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id),
  label TEXT NOT NULL,
  timestamp_sec INTEGER NOT NULL DEFAULT 0,
  chord_symbol TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS whiteboard_strokes (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  user_id TEXT REFERENCES users(id),
  stroke_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES teacher_profiles(user_id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  instrument TEXT NOT NULL,
  skill_level TEXT NOT NULL,
  lessons_count INTEGER NOT NULL DEFAULT 6,
  price_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  is_published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lesson_materials (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES teacher_profiles(user_id) ON DELETE CASCADE,
  room_id TEXT,
  course_id TEXT REFERENCES courses(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  material_type TEXT NOT NULL,
  storage_key TEXT,
  original_filename TEXT,
  external_url TEXT,
  is_downloadable INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lesson_summaries (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL UNIQUE,
  booking_id TEXT REFERENCES class_bookings(id) ON DELETE SET NULL,
  teacher_id TEXT NOT NULL REFERENCES teacher_profiles(user_id),
  student_id TEXT REFERENCES users(id),
  instrument TEXT NOT NULL,
  lesson_date TEXT NOT NULL,
  duration_mins INTEGER NOT NULL,
  topics_covered TEXT NOT NULL DEFAULT '[]',
  theory_concepts TEXT NOT NULL DEFAULT '[]',
  chords_covered TEXT NOT NULL DEFAULT '[]',
  notes_practised TEXT NOT NULL DEFAULT '[]',
  techniques TEXT NOT NULL DEFAULT '[]',
  exercises_completed TEXT NOT NULL DEFAULT '[]',
  teacher_comments TEXT NOT NULL DEFAULT '',
  areas_to_improve TEXT NOT NULL DEFAULT '[]',
  homework_plan TEXT NOT NULL DEFAULT '[]',
  recommended_practice_mins INTEGER NOT NULL DEFAULT 20,
  suggested_next_lesson TEXT NOT NULL DEFAULT '',
  flashcards_json TEXT NOT NULL DEFAULT '[]',
  quiz_json TEXT NOT NULL DEFAULT '[]',
  chapters_json TEXT NOT NULL DEFAULT '[]',
  transcript_text TEXT,
  generation_source TEXT NOT NULL DEFAULT 'evidence_engine',
  status TEXT NOT NULL DEFAULT 'pending_teacher_review',
  approved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS homework_assignments (
  id TEXT PRIMARY KEY,
  summary_id TEXT REFERENCES lesson_summaries(id) ON DELETE SET NULL,
  teacher_id TEXT NOT NULL REFERENCES teacher_profiles(user_id),
  student_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  instructions TEXT NOT NULL,
  target_bpm INTEGER,
  target_chords TEXT NOT NULL DEFAULT '[]',
  recommended_mins INTEGER NOT NULL DEFAULT 15,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'assigned',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS practice_submissions (
  id TEXT PRIMARY KEY,
  homework_id TEXT NOT NULL REFERENCES homework_assignments(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notes TEXT NOT NULL DEFAULT '',
  duration_mins INTEGER NOT NULL DEFAULT 15,
  media_storage_key TEXT,
  media_original_name TEXT,
  media_mime_type TEXT,
  teacher_feedback TEXT,
  score INTEGER,
  reviewed_at TEXT,
  submitted_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS progress_records (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recorded_on TEXT NOT NULL,
  practice_mins INTEGER NOT NULL DEFAULT 0,
  chords_learned TEXT NOT NULL DEFAULT '[]',
  techniques_learned TEXT NOT NULL DEFAULT '[]',
  milestone_label TEXT,
  source TEXT NOT NULL DEFAULT 'lesson'
);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL UNIQUE REFERENCES class_bookings(id) ON DELETE CASCADE,
  teacher_id TEXT NOT NULL REFERENCES teacher_profiles(user_id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL,
  comment TEXT NOT NULL DEFAULT '',
  is_visible INTEGER NOT NULL DEFAULT 1,
  moderated_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'in_app',
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link_url TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reports_and_disputes (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL REFERENCES users(id),
  target_user_id TEXT REFERENCES users(id),
  booking_id TEXT REFERENCES class_bookings(id),
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  resolution_notes TEXT,
  resolved_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  ip_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS stored_files (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  disk_filename TEXT NOT NULL,
  is_private INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_teacher_profiles_pub ON teacher_profiles(is_published, avg_rating DESC);
CREATE INDEX IF NOT EXISTS idx_apps_status ON teacher_applications(status);
CREATE INDEX IF NOT EXISTS idx_bookings_student ON class_bookings(student_id, scheduled_start_utc DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_teacher ON class_bookings(teacher_id, scheduled_start_utc DESC);
CREATE INDEX IF NOT EXISTS idx_demo_email ON demo_eligibility(normalized_email);
CREATE INDEX IF NOT EXISTS idx_demo_ip ON demo_eligibility(device_ip_hash);
CREATE INDEX IF NOT EXISTS idx_payments_student ON payments(student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chord_events_room ON chord_events(room_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_messages_room ON classroom_messages(room_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
`;
