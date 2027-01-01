import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { GENRE_CATALOG, INSTRUMENT_CATALOG, LANGUAGE_OPTIONS } from "@/lib/config/brand";
import { normalizeEmailForAbuseCheck } from "@/lib/utils";

function hashSeedPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function hashValue(value: string): string {
  const salt = process.env.IDENTITY_HASH_SALT || "tunebridge-dev-salt-v1";
  return crypto.createHash("sha256").update(`${salt}:${value}`).digest("hex");
}

function daysFromNowIso(days: number, hourUtc = 14, minUtc = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hourUtc, minUtc, 0, 0);
  return d.toISOString();
}

function daysAgoDate(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

export function seedDatabase(db: DatabaseSync): void {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Legacy dummy seedDatabase() is permanently disabled in production. Use scripts/seed-qa.ts for staging QA accounts.");
  }
  const insertInstrument = db.prepare(
    `INSERT OR IGNORE INTO instruments (id, name, category, chord_engine_support, icon_key) VALUES (?, ?, ?, ?, ?)`
  );
  for (const inst of INSTRUMENT_CATALOG) {
    insertInstrument.run(inst.id, inst.name, inst.category, inst.support, inst.id);
  }

  const insertGenre = db.prepare(
    `INSERT OR IGNORE INTO music_genres (id, name) VALUES (?, ?)`
  );
  for (const g of GENRE_CATALOG) {
    insertGenre.run(g.toLowerCase().replace(/[^a-z0-9]+/g, "-"), g);
  }

  const insertLang = db.prepare(
    `INSERT OR IGNORE INTO languages (code, name, native_name, is_ui_supported) VALUES (?, ?, ?, ?)`
  );
  const uiSupported = new Set(["en", "es", "de", "ja", "hi"]);
  for (const l of LANGUAGE_OPTIONS) {
    insertLang.run(l.code, l.name, l.nativeName, uiSupported.has(l.code) ? 1 : 0);
  }

  const insertCurrency = db.prepare(
    `INSERT OR IGNORE INTO currencies (code, symbol, name, fx_rate_to_usd, tax_label, default_tax_pct, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)`
  );
  const currencies: [string, string, string, number, string, number][] = [
    ["USD", "$", "US Dollar", 1.0, "Sales Tax", 0],
    ["EUR", "€", "Euro", 0.92, "VAT", 19],
    ["GBP", "£", "British Pound", 0.79, "VAT", 20],
    ["JPY", "¥", "Japanese Yen", 154.0, "Consumption Tax", 10],
    ["CAD", "CA$", "Canadian Dollar", 1.38, "GST/HST", 5],
    ["AUD", "A$", "Australian Dollar", 1.53, "GST", 10],
    ["BRL", "R$", "Brazilian Real", 5.75, "ISS", 5],
    ["INR", "₹", "Indian Rupee", 84.2, "GST", 18],
    ["SGD", "S$", "Singapore Dollar", 1.34, "GST", 9],
  ];
  for (const c of currencies) insertCurrency.run(...c);

  const demoPass = hashSeedPassword("TuneBridge2026!");

  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (
      id, email, normalized_email, password_hash, full_name, phone_e164, phone_hash,
      country_code, timezone, preferred_locale, preferred_currency, role, avatar_url,
      onboarding_completed
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const addUser = (
    id: string,
    email: string,
    name: string,
    phone: string,
    cc: string,
    tz: string,
    locale: string,
    currency: string,
    role: string,
    avatar: string | null,
    onboarded = 1
  ) => {
    insertUser.run(
      id,
      email.toLowerCase(),
      normalizeEmailForAbuseCheck(email),
      demoPass,
      name,
      phone,
      hashValue(phone),
      cc,
      tz,
      locale,
      currency,
      role,
      avatar,
      onboarded
    );
  };

  // Admin
  addUser("usr_admin_01", "admin@tunebridge.io", "Hannah Lindholm", "+442079460190", "GB", "Europe/London", "en", "GBP", "admin", null, 1);

  // Students (development demo accounts)
  addUser("usr_student_01", "maya@example.com", "Maya Alvarez", "+14155550142", "US", "America/Los_Angeles", "en", "USD", "student", null, 1);
  addUser("usr_student_02", "kenji@example.com", "Kenji Takahashi", "+81355550188", "JP", "Asia/Tokyo", "ja", "JPY", "student", null, 1);
  addUser("usr_student_03", "sophie@example.com", "Sophie Dubois", "+33142685501", "FR", "Europe/Paris", "en", "EUR", "student", null, 1);
  addUser("usr_student_04", "arjun@example.com", "Arjun Mehta", "+919820155011", "IN", "Asia/Kolkata", "en", "INR", "student", null, 1);

  // Approved Global Teachers
  addUser("usr_teacher_01", "elena.rossi@tunebridge.io", "Elena Rossi", "+4930901820", "DE", "Europe/Berlin", "en", "EUR", "teacher", null, 1);
  addUser("usr_teacher_02", "marcus.cole@tunebridge.io", "Marcus Cole", "+16155550194", "US", "America/Chicago", "en", "USD", "teacher", null, 1);
  addUser("usr_teacher_03", "haruto.sato@tunebridge.io", "Haruto Sato", "+81355550112", "JP", "Asia/Tokyo", "ja", "JPY", "teacher", null, 1);
  addUser("usr_teacher_04", "camila.silva@tunebridge.io", "Camila Silva", "+5511988880101", "BR", "America/Sao_Paulo", "es", "USD", "teacher", null, 1);
  addUser("usr_teacher_05", "david.okonkwo@tunebridge.io", "David Okonkwo", "+442079460921", "GB", "Europe/London", "en", "GBP", "teacher", null, 1);
  addUser("usr_teacher_06", "ananya.rao@tunebridge.io", "Ananya Rao", "+919845011223", "IN", "Asia/Kolkata", "hi", "INR", "teacher", null, 1);

  // Pending Teacher Applicants (for Admin interview/approval workflow)
  addUser("usr_applicant_01", "lukas.berger@example.com", "Lukas Berger", "+4315123456", "DE", "Europe/Berlin", "de", "EUR", "teacher_applicant", null, 1);
  addUser("usr_applicant_02", "sofia.mendes@example.com", "Sofia Mendes", "+34911234567", "ES", "Europe/Madrid", "es", "EUR", "teacher_applicant", null, 1);

  // Global policy
  db.prepare(`
    INSERT OR IGNORE INTO demo_policies (
      id, trial_window_days, free_demo_limit, platform_commission_pct,
      enforce_identity_fingerprint, default_currency, max_global_group_size,
      allow_recording_by_default, updated_by
    ) VALUES ('global', 3, 1, 18.0, 1, 'USD', 25, 0, 'usr_admin_01')
  `).run();

  // Student profiles
  const insertSP = db.prepare(`
    INSERT OR IGNORE INTO student_profiles (
      user_id, preferred_instruments, skill_level, preferred_genres,
      preferred_languages, learning_goals, preferred_timings,
      weekly_practice_goal_mins, streak_days, total_practice_mins
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertSP.run("usr_student_01", '["guitar","piano"]', "beginner", '["Acoustic & Folk","Indie","Pop"]', '["en"]', "Play full acoustic songs with smooth open chord transitions and accompany vocals.", "Weekday evenings (PST)", 180, 6, 465);
  insertSP.run("usr_student_02", '["piano"]', "intermediate", '["Jazz","Film Score"]', '["ja","en"]', "Master ii-V-I voicings and neo-soul comping over jazz standards.", "Weekend mornings (JST)", 240, 11, 920);
  insertSP.run("usr_student_03", '["guitar","ukulele"]', "beginner", '["Bossa Nova & Latin","Acoustic & Folk"]', '["en","fr"]', "Learn fingerstyle patterns and warm nylon-string chords.", "Evenings (CET)", 150, 3, 210);
  insertSP.run("usr_student_04", '["piano","guitar"]', "intermediate", '["Pop","R&B / Soul"]', '["en","hi"]', "Improve ear training and chord inversions for live band accompaniment.", "Late evenings (IST)", 210, 5, 580);

  // Fresh trial records (student_01 already has 1 active demo booking used? Let's keep student_01 with 0 used so reviewer can test Scenario 2 & 3 live!)
  const insertTrial = db.prepare(`
    INSERT OR IGNORE INTO trial_records (
      id, student_id, started_at, expires_at, free_demos_allowed, free_demos_used, identity_fingerprint, status
    ) VALUES (?, ?, ?, ?, 1, ?, ?, ?)
  `);
  insertTrial.run("trl_01", "usr_student_01", daysFromNowIso(0, 0, 0), daysFromNowIso(3, 23, 59), 0, hashValue("fp:maya"), "active");
  insertTrial.run("trl_02", "usr_student_02", daysFromNowIso(-10, 0, 0), daysFromNowIso(-7, 23, 59), 1, hashValue("fp:kenji"), "exhausted");
  insertTrial.run("trl_03", "usr_student_03", daysFromNowIso(-1, 0, 0), daysFromNowIso(2, 23, 59), 0, hashValue("fp:sophie"), "active");
  insertTrial.run("trl_04", "usr_student_04", daysFromNowIso(-5, 0, 0), daysFromNowIso(-2, 23, 59), 1, hashValue("fp:arjun"), "exhausted");

  // Teacher profiles (all 6 approved & published)
  const insertTP = db.prepare(`
    INSERT OR IGNORE INTO teacher_profiles (
      user_id, slug, headline, bio, country_code, timezone, intro_video_url,
      instruments, genres, languages, skill_levels_taught, experience_years,
      teaching_format, currency, hourly_rate_cents, demo_price_cents, max_group_size,
      is_verified, is_published, avg_rating, review_count, total_students,
      total_lessons_taught, response_time_label
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?, ?)
  `);

  insertTP.run(
    "usr_teacher_01", "elena-rossi",
    "Conservatory pianist teaching MIDI-synced harmony & classical phrasing",
    "Trained at Hanns Eisler Berlin with 11 years coaching adult beginners and conservatory applicants. Every lesson streams live MIDI keys directly to your screen so chord extensions and voice-leading click immediately.",
    "DE", "Europe/Berlin", "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    '["piano"]', '["Classical","Jazz","Film Score"]', '["en","de"]', '["beginner","intermediate","advanced"]',
    11, "both", "EUR", 6500, 1800, 8, 4.95, 28, 84, 620, "Under 1 hr"
  );
  insertTP.run(
    "usr_teacher_02", "marcus-cole",
    "Nashville session guitarist — open chords, fingerstyle & blues lead",
    "Fifteen years recording acoustic and electric guitar across Nashville and London. I break down real songs using live fretboard shapes, rhythmic subdivision, and metronome progressions.",
    "US", "America/Chicago", "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    '["guitar","bass"]', '["Acoustic & Folk","Blues","Rock","Indie"]', '["en"]', '["beginner","intermediate","advanced"]',
    15, "both", "USD", 5800, 1500, 10, 4.92, 41, 118, 940, "Under 2 hrs"
  );
  insertTP.run(
    "usr_teacher_03", "haruto-sato",
    "Jazz & neo-soul keys specialist — live chord voicings & improvisation",
    "Berklee alum based in Tokyo. We dissect ii-V-I turnarounds, upper-structure triads, and ear-training drills using a synchronized virtual keyboard and real-time harmonic timeline.",
    "JP", "Asia/Tokyo", "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    '["piano","guitar"]', '["Jazz","R&B / Soul","Electronic / Synth"]', '["ja","en"]', '["intermediate","advanced"]',
    9, "both", "JPY", 720000, 200000, 6, 4.98, 19, 53, 410, "Under 3 hrs"
  );
  insertTP.run(
    "usr_teacher_04", "camila-silva",
    "Bossa nova guitar & ukulele mentor for relaxed global learners",
    "São Paulo conservatory guitarist specializing in Brazilian rhythm, nylon-string fingerstyle, and joyful beginner ukulele ensembles. Clear, bilingual English/Spanish/Portuguese lessons.",
    "BR", "America/Sao_Paulo", "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    '["guitar","ukulele"]', '["Bossa Nova & Latin","Acoustic & Folk","Pop"]', '["en","es","pt"]', '["beginner","intermediate"]',
    8, "both", "USD", 4200, 1200, 12, 4.88, 33, 96, 710, "Under 2 hrs"
  );
  insertTP.run(
    "usr_teacher_05", "david-okonkwo",
    "Session bassist & contemporary gospel keyboard coach",
    "Guildhall-trained multi-instrumentalist touring across the UK. Learn pocket groove, Nashville number system, and rich gospel substitutions with live MIDI accompaniment.",
    "GB", "Europe/London", "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    '["bass","piano","guitar"]', '["Worship & Gospel","R&B / Soul","Pop"]', '["en"]', '["beginner","intermediate","advanced"]',
    12, "private", "GBP", 5200, 1600, 6, 4.90, 22, 61, 490, "Under 2 hrs"
  );
  insertTP.run(
    "usr_teacher_06", "ananya-rao",
    "Cross-genre violinist & acoustic song-arrangement teacher",
    "Trinity College certified violinist blending Western classical bow technique with contemporary pop and film melody arrangements. Patient instruction for first-time players and teens.",
    "IN", "Asia/Kolkata", "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    '["violin","guitar"]', '["Classical","Film Score","Pop"]', '["en","hi"]', '["beginner","intermediate"]',
    7, "both", "INR", 240000, 65000, 8, 4.94, 26, 74, 530, "Under 1 hr"
  );

  // Teacher qualifications
  const insertQual = db.prepare(`
    INSERT OR IGNORE INTO teacher_qualifications (id, teacher_user_id, title, institution, year_awarded, verified_status, verified_by, verified_at)
    VALUES (?, ?, ?, ?, ?, 'verified', 'usr_admin_01', datetime('now'))
  `);
  insertQual.run("qual_01", "usr_teacher_01", "MM Piano Performance", "Hanns Eisler School of Music Berlin", 2016);
  insertQual.run("qual_02", "usr_teacher_02", "BA Commercial Music", "Belmont University Nashville", 2012);
  insertQual.run("qual_03", "usr_teacher_03", "BM Jazz Composition", "Berklee College of Music", 2017);
  insertQual.run("qual_04", "usr_teacher_04", "Licentiate in Classical Guitar", "Conservatório Dramático e Musical de SP", 2018);
  insertQual.run("qual_05", "usr_teacher_05", "BMus Performance", "Guildhall School of Music & Drama", 2015);
  insertQual.run("qual_06", "usr_teacher_06", "ATCL Violin Recital Diploma", "Trinity College London", 2019);

  // Availability windows
  const insertAvail = db.prepare(`
    INSERT OR IGNORE INTO teacher_availability (id, teacher_id, day_of_week, start_time_local, end_time_local, timezone, slot_duration_mins)
    VALUES (?, ?, ?, ?, ?, ?, 60)
  `);
  const teacherTzs: [string, string][] = [
    ["usr_teacher_01", "Europe/Berlin"],
    ["usr_teacher_02", "America/Chicago"],
    ["usr_teacher_03", "Asia/Tokyo"],
    ["usr_teacher_04", "America/Sao_Paulo"],
    ["usr_teacher_05", "Europe/London"],
    ["usr_teacher_06", "Asia/Kolkata"],
  ];
  for (const [tid, tz] of teacherTzs) {
    for (const dow of [1, 2, 3, 4, 5, 6]) {
      insertAvail.run(`avl_${tid}_${dow}`, tid, dow, "10:00", "20:00", tz);
    }
  }

  // Pending Teacher Applications (for Admin Queue)
  const insertApp = db.prepare(`
    INSERT OR IGNORE INTO teacher_applications (
      id, user_id, status, full_name, email, phone_e164, country_code, timezone,
      intro_video_url, instruments, genres, experience_years, certifications_summary,
      languages, portfolio_links, preferred_format, expected_hourly_rate_cents, currency,
      bio, admin_notes, submitted_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertApp.run(
    "app_pending_01", "usr_applicant_01", "interview_scheduled",
    "Lukas Berger", "lukas.berger@example.com", "+4315123456", "DE", "Europe/Berlin",
    "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    '["guitar","ukulele"]', '["Indie","Acoustic & Folk","Rock"]', 6,
    "BA Popular Music — Popakademie Baden-Württemberg",
    '["de","en"]', '["https://youtube.com/watch?v=demo1"]', "both",
    4800, "EUR",
    "Fingerstyle arranger and acoustic songwriting instructor helping adult learners build confident strumming and chord fluency.",
    "Portfolio audio clear. Ready for live teaching rubric evaluation.",
    daysFromNowIso(-4, 10, 0)
  );
  insertApp.run(
    "app_pending_02", "usr_applicant_02", "documents_under_review",
    "Sofia Mendes", "sofia.mendes@example.com", "+34911234567", "ES", "Europe/Madrid",
    "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    '["piano"]', '["Classical","Pop","Film Score"]', 8,
    "Master in Piano Pedagogy — Royal Conservatory of Madrid",
    '["es","en"]', '["https://vimeo.com/demo-sofia"]', "private",
    5500, "EUR",
    "Patient piano educator focusing on healthy wrist technique, sight-reading, and expressive dynamic phrasing.",
    "Checking Madrid conservatory certificate scan.",
    daysFromNowIso(-2, 15, 30)
  );

  // Scheduled interview for Lukas Berger
  db.prepare(`
    INSERT OR IGNORE INTO teacher_interviews (
      id, application_id, interviewer_id, room_id, scheduled_start_utc, duration_mins, status, overall_notes
    ) VALUES (?, ?, ?, ?, ?, 30, 'scheduled', ?)
  `).run(
    "int_01", "app_pending_01", "usr_admin_01", "room_interview_lukas_01",
    daysFromNowIso(1, 15, 0),
    "Focus audition on live chord transition teaching and MIDI/mic readiness."
  );

  // Packages & Subscriptions
  const insertPkg = db.prepare(`
    INSERT OR IGNORE INTO packages (id, teacher_id, title, description, kind, credits_count, price_cents, currency, billing_interval, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);
  insertPkg.run("pkg_01", "usr_teacher_02", "4-Lesson Guitar Starter Pack", "Four 60-min private sessions with custom chord charts and video recaps. Save 10%.", "multi_class_pack", 4, 20880, "USD", "one_time");
  insertPkg.run("pkg_02", "usr_teacher_01", "Monthly Piano Harmony Plan", "4 private lessons per month + weekly homework feedback.", "monthly_subscription", 4, 23400, "EUR", "month");
  insertPkg.run("pkg_03", null, "Global Group Jam Pass (5 Classes)", "Join any 5 live group workshops across guitar, piano, and ukulele.", "group_pass", 5, 7900, "USD", "one_time");

  // Coupons
  const insertCoupon = db.prepare(`
    INSERT OR IGNORE INTO coupons (code, description, discount_pct, discount_flat_cents, currency, max_redemptions, redemptions_used, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `);
  insertCoupon.run("WELCOME15", "15% off first paid lesson or package", 15, null, "USD", 500, 12);
  insertCoupon.run("GROUP10", "$10 off any Group Class Pass", null, 1000, "USD", 200, 4);

  // Group Classes
  const insertGroup = db.prepare(`
    INSERT OR IGNORE INTO group_classes (
      id, teacher_id, room_id, title, description, instrument, skill_level, genre, language,
      scheduled_start_utc, duration_mins, max_students, price_cents, currency, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 60, ?, ?, ?, 'scheduled')
  `);
  insertGroup.run(
    "grp_01", "usr_teacher_02", "room_group_campfire_01",
    "Essential Open Chords & Strumming Lab",
    "Live interactive group session covering G, C, D, and Em7 with real-time fretboard diagrams and metronome switching drills.",
    "guitar", "beginner", "Acoustic & Folk", "en",
    daysFromNowIso(1, 18, 0), 10, 2200, "USD"
  );
  insertGroup.run(
    "grp_02", "usr_teacher_01", "room_group_piano_02",
    "Pop & Film Chord Voicings Workshop",
    "Learn rootless left-hand patterns, sus2/add9 sparkle, and pedal transitions using live synchronized MIDI keys.",
    "piano", "intermediate", "Film Score", "en",
    daysFromNowIso(2, 17, 0), 8, 2500, "EUR"
  );
  insertGroup.run(
    "grp_03", "usr_teacher_04", "room_group_bossa_03",
    "Bossa Nova Rhythm on Guitar & Ukulele",
    "Relaxed Saturday ensemble introducing the classic syncopated thumb pattern over maj7 and m7 shapes.",
    "ukulele", "beginner", "Bossa Nova & Latin", "en",
    daysFromNowIso(3, 19, 0), 12, 1800, "USD"
  );

  // Class Bookings (completed + upcoming private + group)
  const insertBooking = db.prepare(`
    INSERT OR IGNORE INTO class_bookings (
      id, room_id, mode, teacher_id, student_id, group_class_id, instrument, title,
      is_demo, is_free_demo, scheduled_start_utc, duration_mins, student_timezone,
      teacher_timezone, status, price_cents, currency, idempotency_key, meeting_provider,
      started_at, ended_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sandbox', ?, ?)
  `);

  insertBooking.run(
    "bkg_completed_01", "room_lesson_past_01", "private", "usr_teacher_02", "usr_student_01", null,
    "guitar", "Open Chords Foundation: G, C, D & Em", 0, 0,
    daysFromNowIso(-3, 18, 0), 60, "America/Los_Angeles", "America/Chicago",
    "completed", 5800, "USD", "idem_seed_bkg_01",
    daysFromNowIso(-3, 18, 0), daysFromNowIso(-3, 19, 0)
  );
  insertBooking.run(
    "bkg_completed_02", "room_lesson_past_02", "private", "usr_teacher_01", "usr_student_02", null,
    "piano", "Jazz ii-V-I Voicings in C & F Major", 0, 0,
    daysFromNowIso(-2, 12, 0), 60, "Asia/Tokyo", "Europe/Berlin",
    "completed", 6500, "EUR", "idem_seed_bkg_02",
    daysFromNowIso(-2, 12, 0), daysFromNowIso(-2, 13, 0)
  );
  insertBooking.run(
    "bkg_live_demo", "room_studio_live_01", "private", "usr_teacher_02", "usr_student_01", null,
    "guitar", "Live Guitar Chord & Switching Studio", 0, 0,
    daysFromNowIso(0, 17, 0), 60, "America/Los_Angeles", "America/Chicago",
    "confirmed", 5800, "USD", "idem_seed_bkg_03", null, null
  );
  insertBooking.run(
    "bkg_group_join_01", "room_group_campfire_01_s1", "group", "usr_teacher_02", "usr_student_01", "grp_01",
    "guitar", "Essential Open Chords & Strumming Lab", 0, 0,
    daysFromNowIso(1, 18, 0), 60, "America/Los_Angeles", "America/Chicago",
    "confirmed", 2200, "USD", "idem_seed_bkg_04", null, null
  );
  insertBooking.run(
    "bkg_piano_up_01", "room_studio_piano_01", "private", "usr_teacher_01", "usr_student_02", null,
    "piano", "Neo-Soul Voicings & Voice Leading", 0, 0,
    daysFromNowIso(2, 13, 0), 60, "Asia/Tokyo", "Europe/Berlin",
    "confirmed", 6500, "EUR", "idem_seed_bkg_05", null, null
  );

  // Override group booking room_id? Actually keep participants mapped to the SHARED group room_id!
  // Let's seed class_participants for the shared group room + live room
  const insertPart = db.prepare(`
    INSERT OR IGNORE INTO class_participants (id, room_id, user_id, role_in_room, admission_status, hand_raised, joined_at)
    VALUES (?, ?, ?, ?, 'admitted', 0, datetime('now'))
  `);
  insertPart.run("prt_01", "room_studio_live_01", "usr_teacher_02", "host");
  insertPart.run("prt_02", "room_studio_live_01", "usr_student_01", "student");
  insertPart.run("prt_03", "room_group_campfire_01", "usr_teacher_02", "host");
  insertPart.run("prt_04", "room_group_campfire_01", "usr_student_01", "student");
  insertPart.run("prt_05", "room_group_campfire_01", "usr_student_03", "student");
  insertPart.run("prt_06", "room_group_campfire_01", "usr_student_04", "student");

  // Seed Payments & Commissions (reconciled ledger)
  const insertPayment = db.prepare(`
    INSERT OR IGNORE INTO payments (
      id, idempotency_key, student_id, teacher_id, booking_id, purpose, provider,
      provider_payment_id, subtotal_cents, discount_cents, tax_cents, total_cents,
      currency, status, confirmed_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'sandbox', ?, ?, 0, ?, ?, ?, 'succeeded', ?)
  `);
  const insertComm = db.prepare(`
    INSERT OR IGNORE INTO platform_commissions (
      id, payment_id, teacher_id, gross_cents, commission_pct, commission_cents, teacher_net_cents, currency
    ) VALUES (?, ?, ?, ?, 18.0, ?, ?, ?)
  `);

  const paidRows: [string, string, string, string, string, number, number, string, string][] = [
    ["pay_01", "usr_student_01", "usr_teacher_02", "bkg_completed_01", "single_lesson", 5800, 0, "USD", daysFromNowIso(-3, 12, 0)],
    ["pay_02", "usr_student_02", "usr_teacher_01", "bkg_completed_02", "single_lesson", 6500, 1235, "EUR", daysFromNowIso(-2, 10, 0)],
    ["pay_03", "usr_student_01", "usr_teacher_02", "bkg_live_demo", "single_lesson", 5800, 0, "USD", daysFromNowIso(-1, 16, 0)],
    ["pay_04", "usr_student_01", "usr_teacher_02", "bkg_group_join_01", "group_pass", 2200, 0, "USD", daysFromNowIso(-1, 18, 0)],
    ["pay_05", "usr_student_02", "usr_teacher_01", "bkg_piano_up_01", "single_lesson", 6500, 1235, "EUR", daysFromNowIso(0, 8, 0)],
  ];
  for (const [pid, sid, tid, bid, purp, sub, tax, curr, dt] of paidRows) {
    insertPayment.run(pid, `idem_${pid}`, sid, tid, bid, purp, `sbx_${pid}`, sub, tax, sub + tax, curr, dt);
    const comm = Math.round(sub * 0.18);
    insertComm.run(`com_${pid}`, pid, tid, sub, comm, sub - comm, curr);
  }

  // Payout history
  db.prepare(`
    INSERT OR IGNORE INTO teacher_payouts (
      id, teacher_id, period_start, period_end, amount_cents, currency, provider, transfer_ref, status, approved_by, paid_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'stripe_connect', ?, ?, ?, ?)
  `).run("po_01", "usr_teacher_02", daysAgoDate(30), daysAgoDate(7), 4756, "USD", "tr_seed_001", "paid", "usr_admin_01", daysFromNowIso(-2, 9, 0));

  db.prepare(`
    INSERT OR IGNORE INTO teacher_payouts (
      id, teacher_id, period_start, period_end, amount_cents, currency, provider, transfer_ref, status
    ) VALUES (?, ?, ?, ?, ?, ?, 'stripe_connect', NULL, 'pending')
  `).run("po_02", "usr_teacher_01", daysAgoDate(14), daysAgoDate(0), 5330, "EUR");

  // Seed Chord Events for completed lesson & active studio room
  const insertChord = db.prepare(`
    INSERT OR IGNORE INTO chord_events (
      id, room_id, teacher_id, chord_symbol, root_note, quality, instrument,
      notes_json, confidence, source, bar_number, timestamp_sec, is_override
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `);
  insertChord.run("chd_01", "room_lesson_past_01", "usr_teacher_02", "G", "G", "maj", "guitar", '["G2","B2","D3","G3","B3","G4"]', 0.96, "audio_ai", 1, 140);
  insertChord.run("chd_02", "room_lesson_past_01", "usr_teacher_02", "C", "C", "maj", "guitar", '["C3","E3","G3","C4","E4"]', 0.94, "audio_ai", 2, 320);
  insertChord.run("chd_03", "room_lesson_past_01", "usr_teacher_02", "D", "D", "maj", "guitar", '["D3","A3","D4","F#4"]', 0.97, "manual", 3, 540);
  insertChord.run("chd_04", "room_lesson_past_01", "usr_teacher_02", "Em", "E", "min", "guitar", '["E2","B2","E3","G3","B3","E4"]', 0.95, "audio_ai", 4, 810);

  insertChord.run("chd_live_01", "room_studio_live_01", "usr_teacher_02", "G", "G", "maj", "guitar", '["G2","B2","D3","G3","B3","G4"]', 0.98, "manual", 1, 30);
  insertChord.run("chd_live_02", "room_studio_live_01", "usr_teacher_02", "Em7", "E", "min7", "guitar", '["E2","B2","D3","G3","B3","E4"]', 0.91, "audio_ai", 2, 95);
  insertChord.run("chd_live_03", "room_studio_live_01", "usr_teacher_02", "Cadd9", "C", "add9", "guitar", '["C3","E3","G3","D4","G4"]', 0.95, "manual", 3, 150);
  insertChord.run("chd_live_04", "room_studio_live_01", "usr_teacher_02", "D", "D", "maj", "guitar", '["D3","A3","D4","F#4"]', 0.97, "manual", 4, 210);

  // Classroom chat seed
  db.prepare(`
    INSERT OR IGNORE INTO classroom_messages (id, room_id, sender_id, sender_name, sender_role, body)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run("msg_01", "room_studio_live_01", "usr_teacher_02", "Marcus Cole", "teacher", "Welcome! Keep your ring finger anchored on the 3rd fret B string when moving from G to Em7 and Cadd9.");

  // Seed completed lesson summary (approved & visible to Maya)
  db.prepare(`
    INSERT OR IGNORE INTO lesson_summaries (
      id, room_id, booking_id, teacher_id, student_id, instrument, lesson_date, duration_mins,
      topics_covered, theory_concepts, chords_covered, notes_practised, techniques,
      exercises_completed, teacher_comments, areas_to_improve, homework_plan,
      recommended_practice_mins, suggested_next_lesson, flashcards_json, quiz_json,
      chapters_json, generation_source, status, approved_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'evidence_engine', 'approved_shared', ?)
  `).run(
    "sum_01", "room_lesson_past_01", "bkg_completed_01", "usr_teacher_02", "usr_student_01",
    "guitar", daysFromNowIso(-3, 18, 0), 60,
    '["Open chord shapes G, C, D, Em","Steady eighth-note strumming pattern (D-D-U-U-D-U)","Anchor finger transitions"]',
    '["Key of G Major diatonic chords (I - IV - V - vi)","Root notes on low E and A strings"]',
    '["G","C","D","Em"]',
    '["G2","B2","D3","C3","E3","A3","F#4"]',
    '["Curved finger placement","Mute low E on D major"]',
    '["4-beat chord switching G→C→D→Em at 68 BPM","Muted strum timing drill"]',
    "Strong pitch clarity on G and Em already! Focus on keeping your wrist relaxed during the C to D pivot.",
    '["Avoid touching the high E string with the palm when forming C major","Land all fingers simultaneously on D major"]',
    '[{"title":"Chord Cleanliness Warmup","minutes":5,"detail":"Arpeggiate G, C, D, and Em string by string."},{"title":"G-C-D-Em Metronome Loop","minutes":10,"detail":"Switch smoothly on beat 1 at 68 BPM, bump to 74 BPM only when clean."},{"title":"Strumming Groove","minutes":5,"detail":"Loop D-D-U-U-D-U with ghost upstrokes."}]',
    20,
    "G to Em7 to Cadd9 anchor transitions + intro to capo transposition",
    '[{"front":"Notes in G Major triad","back":"G - B - D"},{"front":"Relative minor of G Major","back":"E minor (Em)"},{"front":"Strings muted in open D Major","back":"Low E (6th) string"}]',
    '[{"question":"Which degree is C major in the key of G major?","options":["II","IV","V","vi"],"answerIndex":1},{"question":"Which notes build an E minor chord?","options":["E, G, B","E, G#, B","E, F#, B","E, A, B"],"answerIndex":0}]',
    '[{"time":"02:20","label":"G Major Shape & Finger Curve"},{"time":"05:20","label":"C Major Clarity Check"},{"time":"09:00","label":"D Major Root & Muting"},{"time":"13:30","label":"Em Groove Progression"}]',
    daysFromNowIso(-3, 20, 0)
  );

  // Homework assignments
  const insertHw = db.prepare(`
    INSERT OR IGNORE INTO homework_assignments (
      id, summary_id, teacher_id, student_id, title, instructions,
      target_bpm, target_chords, recommended_mins, due_date, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertHw.run(
    "hw_01", "sum_01", "usr_teacher_02", "usr_student_01",
    "G → C → D → Em Smooth Transitions",
    "Play 4 bars per chord at 68 BPM without stopping your strumming hand. Record a 60-second audio or video clip showing the transition from C to D.",
    68, '["G","C","D","Em"]', 20, daysAgoDate(-3), "assigned"
  );
  insertHw.run(
    "hw_02", null, "usr_teacher_01", "usr_student_02",
    "Rootless ii-V-I Comping in F Major",
    "Practice Gm7 (A-type), C9 (B-type), and Fmaj7 across two octaves with metronome on beats 2 and 4.",
    92, '["Gm7","C7","Fmaj7"]', 25, daysAgoDate(-1), "submitted"
  );

  // Progress records (last 14 days realistic chart data)
  const insertProg = db.prepare(`
    INSERT OR IGNORE INTO progress_records (id, student_id, recorded_on, practice_mins, chords_learned, techniques_learned, milestone_label, source)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const mayaLogs: [number, number, string, string, string | null][] = [
    [12, 25, '["G","Em"]', '["Basic down-strum"]', "First clean G chord"],
    [10, 30, '["C"]', '["Arpeggio check"]', null],
    [8, 35, '["D"]', '["Low E muting"]', null],
    [6, 40, '["G","C"]', '["G-C pivot"]', null],
    [4, 25, '["Em"]', '["Eighth-note strum"]', null],
    [3, 60, '["G","C","D","Em"]', '["D-D-U-U-D-U groove"]', "Completed first 4-chord progression"],
    [2, 30, '["Cadd9"]', '["Anchor finger"]', null],
    [1, 35, '["Em7"]', '["Metronome 68 BPM"]', "6-day practice streak"],
    [0, 20, '["G","C","D","Em"]', '["Clean chord ringing"]', null],
  ];
  mayaLogs.forEach(([ago, mins, chords, tech, mile], idx) => {
    insertProg.run(`prg_maya_${idx}`, "usr_student_01", daysAgoDate(ago), mins, chords, tech, mile, ago === 3 ? "lesson" : "practice");
  });

  // Reviews
  db.prepare(`
    INSERT OR IGNORE INTO reviews (id, booking_id, teacher_id, student_id, rating, comment, is_visible)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run(
    "rev_01", "bkg_completed_01", "usr_teacher_02", "usr_student_01", 5,
    "Watching the fretboard highlight each chord in real time made G-C-D click in a single session."
  );
  db.prepare(`
    INSERT OR IGNORE INTO reviews (id, booking_id, teacher_id, student_id, rating, comment, is_visible)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run(
    "rev_02", "bkg_completed_02", "usr_teacher_01", "usr_student_02", 5,
    "Elena's live MIDI keyboard sync is unmatched for seeing jazz voice leading clearly."
  );

  // Courses & Materials
  db.prepare(`
    INSERT OR IGNORE INTO courses (id, teacher_id, title, description, instrument, skill_level, lessons_count, price_cents, currency, is_published)
    VALUES (?, ?, ?, ?, ?, ?, 6, ?, ?, 1)
  `).run("crs_01", "usr_teacher_02", "First 6 Weeks on Acoustic Guitar", "Build effortless open chords, strumming rhythm, and play 5 songs.", "guitar", "beginner", 29000, "USD");

  db.prepare(`
    INSERT OR IGNORE INTO lesson_materials (id, teacher_id, room_id, course_id, title, material_type, external_url, is_downloadable)
    VALUES (?, ?, ?, ?, ?, 'exercise', ?, 1)
  `).run("mat_01", "usr_teacher_02", "room_studio_live_01", "crs_01", "G-Em7-Cadd9-D Anchor Transition Chart", "https://tunebridge.io/resources/g-em7-cadd9-d", );

  // Notifications
  const insertNotif = db.prepare(`
    INSERT OR IGNORE INTO notifications (id, user_id, channel, category, title, body, link_url, is_read)
    VALUES (?, ?, 'in_app', ?, ?, ?, ?, ?)
  `);
  insertNotif.run("ntf_01", "usr_student_01", "summary", "Lesson summary ready", "Marcus Cole shared your report for Open Chords Foundation: G, C, D & Em.", "/classroom/room_lesson_past_01/report", 0);
  insertNotif.run("ntf_02", "usr_student_01", "homework", "Homework reminder", "G → C → D → Em Smooth Transitions is ready for your practice recording.", "/student?tab=homework", 0);
  insertNotif.run("ntf_03", "usr_admin_01", "application", "Interview scheduled tomorrow", "Lukas Berger's live teaching audition is scheduled with room ready.", "/admin?tab=applications", 0);
  insertNotif.run("ntf_04", "usr_teacher_02", "booking", "Upcoming live studio session", "Maya Alvarez is booked for Live Guitar Chord & Switching Studio.", "/classroom/room_studio_live_01", 0);

  // Audit logs
  db.prepare(`
    INSERT OR IGNORE INTO audit_logs (id, actor_id, actor_role, action, entity_type, entity_id, metadata_json)
    VALUES (?, 'usr_admin_01', 'admin', 'teacher.approved', 'teacher_application', 'seed_teacher_02', '{"teacher":"Marcus Cole","scoreAvg":4.8}')
  `).run("aud_01");
  db.prepare(`
    INSERT OR IGNORE INTO audit_logs (id, actor_id, actor_role, action, entity_type, entity_id, metadata_json)
    VALUES (?, 'usr_admin_01', 'admin', 'interview.scheduled', 'teacher_application', 'app_pending_01', '{"applicant":"Lukas Berger"}')
  `).run("aud_02");
}
