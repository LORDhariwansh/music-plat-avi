-- ==============================================================================
-- TuneBridge — Performance Indexes & Strict Default-Deny RLS (Supabase / Postgres)
-- Auth Model: Custom server-side session auth (users + sessions with scrypt).
--   All privileged reads/writes happen strictly on the server via
--   SUPABASE_SERVICE_ROLE_KEY or the pooled Postgres DATABASE_URL/POSTGRES_URL.
--   Therefore:
--   - RLS is ENABLED on every table in public.
--   - Only non-PII reference catalogs are readable by anon/authenticated.
--   - All other tables revoke anon/authenticated privileges and carry no
--     permissive public policies (strict default-deny via Data API).
--   - No SECURITY DEFINER helpers are exposed in the public schema.
-- ==============================================================================

-- ---------- PERFORMANCE & FOREIGN KEY INDEXES ----------
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users(role);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON public.sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON public.sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_teacher_profiles_published ON public.teacher_profiles(is_published, avg_rating DESC);
CREATE INDEX IF NOT EXISTS idx_teacher_applications_user ON public.teacher_applications(user_id);
CREATE INDEX IF NOT EXISTS idx_teacher_applications_status ON public.teacher_applications(status, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_teacher_qualifications_user ON public.teacher_qualifications(teacher_user_id);
CREATE INDEX IF NOT EXISTS idx_teacher_qualifications_app ON public.teacher_qualifications(application_id);
CREATE INDEX IF NOT EXISTS idx_teacher_interviews_app ON public.teacher_interviews(application_id);
CREATE INDEX IF NOT EXISTS idx_teacher_interviews_interviewer ON public.teacher_interviews(interviewer_id);
CREATE INDEX IF NOT EXISTS idx_teacher_verifications_user ON public.teacher_verification_records(teacher_user_id);
CREATE INDEX IF NOT EXISTS idx_teacher_availability_teacher ON public.teacher_availability(teacher_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_packages_teacher ON public.packages(teacher_id);
CREATE INDEX IF NOT EXISTS idx_group_classes_teacher ON public.group_classes(teacher_id);
CREATE INDEX IF NOT EXISTS idx_group_classes_start ON public.group_classes(scheduled_start_utc ASC) WHERE status = 'scheduled';
CREATE INDEX IF NOT EXISTS idx_bookings_student ON public.class_bookings(student_id, scheduled_start_utc DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_teacher ON public.class_bookings(teacher_id, scheduled_start_utc DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_group ON public.class_bookings(group_class_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON public.class_bookings(status);
CREATE INDEX IF NOT EXISTS idx_class_participants_user ON public.class_participants(user_id);
CREATE INDEX IF NOT EXISTS idx_class_attendance_user ON public.class_attendance(user_id);
CREATE INDEX IF NOT EXISTS idx_recording_consents_user ON public.recording_consents(user_id);
CREATE INDEX IF NOT EXISTS idx_demo_elig_student ON public.demo_eligibility(student_id);
CREATE INDEX IF NOT EXISTS idx_demo_elig_email ON public.demo_eligibility(normalized_email);
CREATE INDEX IF NOT EXISTS idx_demo_elig_phone ON public.demo_eligibility(phone_hash) WHERE phone_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_demo_elig_ip ON public.demo_eligibility(device_ip_hash) WHERE device_ip_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payments_student ON public.payments(student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_teacher ON public.payments(teacher_id);
CREATE INDEX IF NOT EXISTS idx_payments_booking ON public.payments(booking_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.payments(status);
CREATE INDEX IF NOT EXISTS idx_payment_events_payment ON public.payment_events(payment_id);
CREATE INDEX IF NOT EXISTS idx_commissions_teacher ON public.platform_commissions(teacher_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_refunds_payment ON public.refunds(payment_id);
CREATE INDEX IF NOT EXISTS idx_refunds_booking ON public.refunds(booking_id);
CREATE INDEX IF NOT EXISTS idx_payouts_teacher ON public.teacher_payouts(teacher_id, status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_student ON public.subscriptions(student_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_package ON public.subscriptions(package_id);
CREATE INDEX IF NOT EXISTS idx_chord_events_room ON public.chord_events(room_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_notes_room ON public.detected_musical_notes(room_id, detected_at ASC);
CREATE INDEX IF NOT EXISTS idx_notes_chord_event ON public.detected_musical_notes(chord_event_id);
CREATE INDEX IF NOT EXISTS idx_messages_room ON public.classroom_messages(room_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_bookmarks_room ON public.lesson_bookmarks(room_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_whiteboard_room ON public.whiteboard_strokes(room_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_courses_teacher ON public.courses(teacher_id);
CREATE INDEX IF NOT EXISTS idx_materials_teacher ON public.lesson_materials(teacher_id);
CREATE INDEX IF NOT EXISTS idx_materials_course ON public.lesson_materials(course_id);
CREATE INDEX IF NOT EXISTS idx_materials_room ON public.lesson_materials(room_id);
CREATE INDEX IF NOT EXISTS idx_summaries_student ON public.lesson_summaries(student_id, lesson_date DESC);
CREATE INDEX IF NOT EXISTS idx_summaries_teacher ON public.lesson_summaries(teacher_id, lesson_date DESC);
CREATE INDEX IF NOT EXISTS idx_homework_student ON public.homework_assignments(student_id, status);
CREATE INDEX IF NOT EXISTS idx_homework_teacher ON public.homework_assignments(teacher_id);
CREATE INDEX IF NOT EXISTS idx_homework_summary ON public.homework_assignments(summary_id);
CREATE INDEX IF NOT EXISTS idx_submissions_homework ON public.practice_submissions(homework_id);
CREATE INDEX IF NOT EXISTS idx_submissions_student ON public.practice_submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_progress_student ON public.progress_records(student_id, recorded_on DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_teacher ON public.reviews(teacher_id, is_visible, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_student ON public.reviews(student_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_reporter ON public.reports_and_disputes(reporter_id);
CREATE INDEX IF NOT EXISTS idx_reports_status ON public.reports_and_disputes(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_stored_files_owner ON public.stored_files(owner_id, purpose);

-- ---------- ENABLE RLS ON ALL PUBLIC TABLES ----------
ALTER TABLE public.instruments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_genres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.languages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.currencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_qualifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_interviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_verification_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_shortlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recording_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trial_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_eligibility ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chord_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.detected_musical_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classroom_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whiteboard_strokes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homework_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.practice_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.progress_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports_and_disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stored_files ENABLE ROW LEVEL SECURITY;

-- ---------- LEAST-PRIVILEGE GRANTS ----------
-- Revoke default broad access from Data API roles on every public table,
-- then explicitly grant SELECT only on non-PII reference catalogs.
-- All application reads/writes execute server-side using service_role or Postgres pool.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;

GRANT SELECT ON public.instruments, public.music_genres, public.languages, public.currencies
  TO anon, authenticated;

-- ---------- PUBLIC READ POLICIES FOR NON-PII CATALOGS ----------
CREATE POLICY instruments_public_read
  ON public.instruments FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY music_genres_public_read
  ON public.music_genres FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY languages_public_read
  ON public.languages FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY currencies_active_public_read
  ON public.currencies FOR SELECT
  TO anon, authenticated
  USING (is_active = TRUE);
