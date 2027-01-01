import type { DatabaseSync } from "node:sqlite";
import { hashIdentifier } from "@/lib/auth/session";
import { normalizeEmailForAbuseCheck } from "@/lib/utils";

export interface DemoPolicy {
  trial_window_days: number;
  free_demo_limit: number;
  platform_commission_pct: number;
  enforce_identity_fingerprint: number;
  default_currency: string;
  max_global_group_size: number;
  allow_recording_by_default: number;
}

export interface DemoEligibilityResult {
  eligibleForFreeDemo: boolean;
  reason: string;
  freeDemosUsed: number;
  freeDemosAllowed: number;
  trialExpiresAt: string;
  isWithinTrialWindow: boolean;
  isDuplicateIdentityFlagged: boolean;
  policy: DemoPolicy;
}

export function getDemoPolicy(db: DatabaseSync): DemoPolicy {
  const row = db
    .prepare("SELECT * FROM demo_policies WHERE id = 'global'")
    .get() as unknown as DemoPolicy | undefined;
  return (
    row || {
      trial_window_days: 3,
      free_demo_limit: 1,
      platform_commission_pct: 18,
      enforce_identity_fingerprint: 1,
      default_currency: "USD",
      max_global_group_size: 25,
      allow_recording_by_default: 0,
    }
  );
}

export function ensureTrialRecord(
  db: DatabaseSync,
  studentId: string,
  policy: DemoPolicy,
  fingerprint?: string
): {
  started_at: string;
  expires_at: string;
  free_demos_allowed: number;
  free_demos_used: number;
  status: string;
} {
  const existing = db
    .prepare("SELECT * FROM trial_records WHERE student_id = ?")
    .get(studentId) as
    | {
        started_at: string;
        expires_at: string;
        free_demos_allowed: number;
        free_demos_used: number;
        status: string;
      }
    | undefined;
  if (existing) return existing;

  const started = new Date();
  const expires = new Date(
    started.getTime() + policy.trial_window_days * 24 * 60 * 60 * 1000
  );
  db.prepare(`
    INSERT INTO trial_records (id, student_id, started_at, expires_at, free_demos_allowed, free_demos_used, identity_fingerprint, status)
    VALUES (?, ?, ?, ?, ?, 0, ?, 'active')
  `).run(
    `trl_${studentId.slice(0, 12)}`,
    studentId,
    started.toISOString(),
    expires.toISOString(),
    policy.free_demo_limit,
    fingerprint || null
  );

  return {
    started_at: started.toISOString(),
    expires_at: expires.toISOString(),
    free_demos_allowed: policy.free_demo_limit,
    free_demos_used: 0,
    status: "active",
  };
}

export function evaluateDemoEligibility(
  db: DatabaseSync,
  params: {
    studentId: string;
    email: string;
    phoneE164?: string | null;
    ip?: string | null;
  }
): DemoEligibilityResult {
  const policy = getDemoPolicy(db);
  const normEmail = normalizeEmailForAbuseCheck(params.email);
  const phoneHash = params.phoneE164 ? hashIdentifier(params.phoneE164) : null;
  const ipHash = params.ip ? hashIdentifier(params.ip) : null;
  const trial = ensureTrialRecord(db, params.studentId, policy, ipHash || undefined);

  const nowMs = Date.now();
  const expiresMs = new Date(trial.expires_at).getTime();
  const isWithinTrialWindow = nowMs <= expiresMs;
  const effectiveAllowed = Math.min(trial.free_demos_allowed, policy.free_demo_limit);

  // Check abuse-prevention duplicate claims across other accounts
  let isDuplicate = false;
  if (policy.enforce_identity_fingerprint) {
    const dupRow = db
      .prepare(`
        SELECT id FROM demo_eligibility
        WHERE is_blocked_duplicate = 0
          AND student_id != ?
          AND (
            normalized_email = ?
            ${phoneHash ? "OR phone_hash = ?" : ""}
          )
        LIMIT 1
      `)
      .get(...(phoneHash ? [params.studentId, normEmail, phoneHash] : [params.studentId, normEmail]));
    if (dupRow) isDuplicate = true;
  }

  if (isDuplicate) {
    return {
      eligibleForFreeDemo: false,
      reason:
        "A free introductory demo has already been claimed by an associated email or phone identity. Additional demos require payment.",
      freeDemosUsed: trial.free_demos_used,
      freeDemosAllowed: effectiveAllowed,
      trialExpiresAt: trial.expires_at,
      isWithinTrialWindow,
      isDuplicateIdentityFlagged: true,
      policy,
    };
  }

  if (trial.free_demos_used >= effectiveAllowed) {
    return {
      eligibleForFreeDemo: false,
      reason: `Free demo limit reached (${trial.free_demos_used}/${effectiveAllowed} used). Additional demos are paid at the teacher's demo rate.`,
      freeDemosUsed: trial.free_demos_used,
      freeDemosAllowed: effectiveAllowed,
      trialExpiresAt: trial.expires_at,
      isWithinTrialWindow,
      isDuplicateIdentityFlagged: false,
      policy,
    };
  }

  if (!isWithinTrialWindow) {
    return {
      eligibleForFreeDemo: false,
      reason: `Your ${policy.trial_window_days}-day introductory trial window has expired. Additional demos and lessons require payment.`,
      freeDemosUsed: trial.free_demos_used,
      freeDemosAllowed: effectiveAllowed,
      trialExpiresAt: trial.expires_at,
      isWithinTrialWindow: false,
      isDuplicateIdentityFlagged: false,
      policy,
    };
  }

  return {
    eligibleForFreeDemo: true,
    reason: `Eligible for your free introductory demo (${effectiveAllowed - trial.free_demos_used} remaining within trial window).`,
    freeDemosUsed: trial.free_demos_used,
    freeDemosAllowed: effectiveAllowed,
    trialExpiresAt: trial.expires_at,
    isWithinTrialWindow: true,
    isDuplicateIdentityFlagged: false,
    policy,
  };
}
