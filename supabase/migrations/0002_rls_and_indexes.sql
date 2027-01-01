-- ==============================================================================
-- TuneBridge — Performance Indexes & Row Level Security (Supabase / PostgreSQL)
-- ==============================================================================

-- ---------- INDEXES ----------
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);
CREATE INDEX idx_teacher_profiles_published ON teacher_profiles(is_published, avg_rating DESC);
CREATE INDEX idx_teacher_applications_status ON teacher_applications(status, submitted_at DESC);
CREATE INDEX idx_teacher_interviews_app ON teacher_interviews(application_id);
CREATE INDEX idx_teacher_availability_teacher ON teacher_availability(teacher_id, day_of_week);
CREATE INDEX idx_bookings_student ON class_bookings(student_id, scheduled_start_utc DESC);
CREATE INDEX idx_bookings_teacher ON class_bookings(teacher_id, scheduled_start_utc DESC);
CREATE INDEX idx_bookings_status ON class_bookings(status);
CREATE INDEX idx_group_classes_start ON group_classes(scheduled_start_utc ASC) WHERE status = 'scheduled';
CREATE INDEX idx_demo_elig_email ON demo_eligibility(normalized_email);
CREATE INDEX idx_demo_elig_phone ON demo_eligibility(phone_hash) WHERE phone_hash IS NOT NULL;
CREATE INDEX idx_demo_elig_ip ON demo_eligibility(device_ip_hash) WHERE device_ip_hash IS NOT NULL;
CREATE INDEX idx_payments_student ON payments(student_id, created_at DESC);
CREATE INDEX idx_payments_status ON payments(status);
CREATE INDEX idx_commissions_teacher ON platform_commissions(teacher_id, created_at DESC);
CREATE INDEX idx_payouts_teacher ON teacher_payouts(teacher_id, status);
CREATE INDEX idx_chord_events_room ON chord_events(room_id, created_at ASC);
CREATE INDEX idx_notes_room ON detected_musical_notes(room_id, detected_at ASC);
CREATE INDEX idx_messages_room ON classroom_messages(room_id, created_at ASC);
CREATE INDEX idx_summaries_student ON lesson_summaries(student_id, lesson_date DESC);
CREATE INDEX idx_summaries_teacher ON lesson_summaries(teacher_id, lesson_date DESC);
CREATE INDEX idx_homework_student ON homework_assignments(student_id, status);
CREATE INDEX idx_submissions_homework ON practice_submissions(homework_id);
CREATE INDEX idx_progress_student ON progress_records(student_id, recorded_on DESC);
CREATE INDEX idx_reviews_teacher ON reviews(teacher_id, is_visible, created_at DESC);
CREATE INDEX idx_notifications_user ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX idx_audit_logs_created ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);

-- ---------- HELPER ----------
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin' AND is_suspended = FALSE
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- ---------- ENABLE RLS ----------
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_qualifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_interviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE trial_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE demo_eligibility ENABLE ROW LEVEL SECURITY;
ALTER TABLE chord_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE lesson_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE homework_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE practice_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE progress_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports_and_disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- ---------- POLICIES ----------
CREATE POLICY users_self_read ON users FOR SELECT USING (id = auth.uid() OR public.is_admin());
CREATE POLICY users_self_update ON users FOR UPDATE USING (id = auth.uid() OR public.is_admin());

CREATE POLICY student_profiles_owner ON student_profiles FOR ALL USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY teacher_profiles_public_read ON teacher_profiles FOR SELECT
  USING (is_published = TRUE OR user_id = auth.uid() OR public.is_admin());
CREATE POLICY teacher_profiles_owner_update ON teacher_profiles FOR UPDATE
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY teacher_apps_owner_or_admin ON teacher_applications FOR SELECT
  USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY teacher_apps_insert ON teacher_applications FOR INSERT
  WITH CHECK (user_id = auth.uid());
CREATE POLICY teacher_apps_admin_update ON teacher_applications FOR UPDATE
  USING (public.is_admin());

CREATE POLICY bookings_participant_read ON class_bookings FOR SELECT
  USING (student_id = auth.uid() OR teacher_id = auth.uid() OR public.is_admin());

CREATE POLICY payments_owner_read ON payments FOR SELECT
  USING (student_id = auth.uid() OR teacher_id = auth.uid() OR public.is_admin());

CREATE POLICY commissions_teacher_or_admin ON platform_commissions FOR SELECT
  USING (teacher_id = auth.uid() OR public.is_admin());

CREATE POLICY payouts_teacher_or_admin ON teacher_payouts FOR SELECT
  USING (teacher_id = auth.uid() OR public.is_admin());

CREATE POLICY trial_owner_read ON trial_records FOR SELECT
  USING (student_id = auth.uid() OR public.is_admin());

CREATE POLICY summaries_authorized_read ON lesson_summaries FOR SELECT
  USING (
    public.is_admin()
    OR teacher_id = auth.uid()
    OR (student_id = auth.uid() AND status = 'approved_shared')
  );

CREATE POLICY homework_authorized ON homework_assignments FOR SELECT
  USING (student_id = auth.uid() OR teacher_id = auth.uid() OR public.is_admin());

CREATE POLICY submissions_authorized ON practice_submissions FOR SELECT
  USING (
    student_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM homework_assignments h
      WHERE h.id = practice_submissions.homework_id AND h.teacher_id = auth.uid()
    )
  );

CREATE POLICY progress_owner_or_admin ON progress_records FOR SELECT
  USING (student_id = auth.uid() OR public.is_admin());

CREATE POLICY reviews_public_visible ON reviews FOR SELECT
  USING (is_visible = TRUE OR student_id = auth.uid() OR teacher_id = auth.uid() OR public.is_admin());

CREATE POLICY notifications_owner ON notifications FOR ALL
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY audit_logs_admin_only ON audit_logs FOR SELECT USING (public.is_admin());
