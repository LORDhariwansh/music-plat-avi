export type AppRole = "student" | "teacher_applicant" | "teacher" | "admin";

export interface RoleNavItem {
  id: string;
  label: string;
  href: string;
  /** Optional dashboard tab id to match query param highlight */
  tab?: string;
}

export function getDashboardHref(role?: string | null): string {
  if (role === "admin") return "/admin/dashboard";
  if (role === "teacher") return "/teacher/dashboard";
  if (role === "teacher_applicant") return "/apply-teacher";
  return "/student/dashboard";
}

export function isRoleAllowedOnPath(role: AppRole, pathname: string): boolean {
  if (pathname.startsWith("/admin")) return role === "admin";
  if (pathname.startsWith("/teacher/") || pathname === "/teacher") {
    return role === "teacher" || role === "admin";
  }
  if (pathname.startsWith("/student")) {
    return role === "student" || role === "admin";
  }
  // Teachers should not use the student-only marketplace directory
  if (pathname === "/teachers" && role === "teacher") return false;
  return true;
}

export const STUDENT_NAV: RoleNavItem[] = [
  { id: "overview", label: "Dashboard", href: "/student/dashboard", tab: "overview" },
  { id: "find-teachers", label: "Find Teachers", href: "/teachers" },
  { id: "bookings", label: "My Classes", href: "/student/dashboard?tab=bookings", tab: "bookings" },
  { id: "progress", label: "My Learning", href: "/student/dashboard?tab=progress", tab: "progress" },
  { id: "homework", label: "Practice", href: "/student/dashboard?tab=homework", tab: "homework" },
  { id: "messages", label: "Messages", href: "/student/dashboard?tab=messages", tab: "messages" },
  { id: "settings", label: "Profile", href: "/student/dashboard?tab=settings", tab: "settings" },
];

export const TEACHER_NAV: RoleNavItem[] = [
  { id: "overview", label: "Dashboard", href: "/teacher/dashboard", tab: "overview" },
  { id: "classes", label: "My Classes", href: "/teacher/dashboard?tab=classes", tab: "classes" },
  { id: "students", label: "My Students", href: "/teacher/dashboard?tab=students", tab: "students" },
  { id: "schedule", label: "Schedule", href: "/teacher/dashboard?tab=schedule", tab: "schedule" },
  { id: "create", label: "Create Class", href: "/teacher/dashboard?tab=create", tab: "create" },
  { id: "materials", label: "Teaching Materials", href: "/teacher/dashboard?tab=materials", tab: "materials" },
  { id: "earnings", label: "Earnings", href: "/teacher/dashboard?tab=earnings", tab: "earnings" },
  { id: "messages", label: "Messages", href: "/teacher/dashboard?tab=messages", tab: "messages" },
  { id: "profile", label: "My Profile", href: "/teacher/dashboard?tab=profile", tab: "profile" },
];

export const ADMIN_NAV: RoleNavItem[] = [
  { id: "overview", label: "Dashboard", href: "/admin/dashboard?tab=overview", tab: "overview" },
  { id: "applications", label: "Teacher Applications", href: "/admin/dashboard?tab=applications", tab: "applications" },
  { id: "interviews", label: "Interviews", href: "/admin/dashboard?tab=interviews", tab: "interviews" },
  { id: "teachers", label: "Teachers", href: "/admin/dashboard?tab=teachers", tab: "teachers" },
  { id: "students", label: "Students", href: "/admin/dashboard?tab=students", tab: "students" },
  { id: "classes", label: "Classes", href: "/admin/dashboard?tab=classes", tab: "classes" },
  { id: "finance", label: "Payments", href: "/admin/dashboard?tab=finance", tab: "finance" },
  { id: "reports", label: "Reports", href: "/admin/dashboard?tab=reports", tab: "reports" },
  { id: "policies", label: "Settings", href: "/admin/dashboard?tab=policies", tab: "policies" },
];

export const APPLICANT_NAV: RoleNavItem[] = [
  { id: "application", label: "My Application", href: "/apply-teacher" },
];

export const GUEST_NAV: RoleNavItem[] = [
  { id: "find-teachers", label: "Find Teachers", href: "/teachers" },
  { id: "apply-teacher", label: "Apply to Teach", href: "/apply-teacher" },
];

export function getNavForRole(role?: string | null): RoleNavItem[] {
  if (role === "admin") return ADMIN_NAV;
  if (role === "teacher") return TEACHER_NAV;
  if (role === "student") return STUDENT_NAV;
  if (role === "teacher_applicant") return APPLICANT_NAV;
  return GUEST_NAV;
}

export function getHeaderNavForRole(role?: string | null): RoleNavItem[] {
  if (role === "teacher") {
    return [
      { id: "overview", label: "Dashboard", href: "/teacher/dashboard" },
      { id: "classes", label: "My Classes", href: "/teacher/dashboard?tab=classes" },
      { id: "students", label: "My Students", href: "/teacher/dashboard?tab=students" },
      { id: "schedule", label: "Schedule", href: "/teacher/dashboard?tab=schedule" },
      { id: "create", label: "Create Class", href: "/teacher/dashboard?tab=create" },
      { id: "earnings", label: "Earnings", href: "/teacher/dashboard?tab=earnings" },
    ];
  }
  if (role === "admin") {
    return [
      { id: "overview", label: "Dashboard", href: "/admin/dashboard?tab=overview" },
      { id: "applications", label: "Applications", href: "/admin/dashboard?tab=applications" },
      { id: "teachers", label: "Teachers", href: "/admin/dashboard?tab=teachers" },
      { id: "students", label: "Students", href: "/admin/dashboard?tab=students" },
      { id: "finance", label: "Payments", href: "/admin/dashboard?tab=finance" },
      { id: "policies", label: "Settings", href: "/admin/dashboard?tab=policies" },
    ];
  }
  if (role === "student") {
    return [
      { id: "overview", label: "Dashboard", href: "/student/dashboard" },
      { id: "find-teachers", label: "Find Teachers", href: "/teachers" },
      { id: "bookings", label: "My Classes", href: "/student/dashboard?tab=bookings" },
      { id: "homework", label: "Practice", href: "/student/dashboard?tab=homework" },
      { id: "messages", label: "Messages", href: "/student/dashboard?tab=messages" },
    ];
  }
  if (role === "teacher_applicant") {
    return [{ id: "application", label: "My Application", href: "/apply-teacher" }];
  }
  return GUEST_NAV;
}

export function sanitizeNextPath(next: string | null | undefined, role: string): string {
  const fallback = getDashboardHref(role);
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//")) return fallback;
  // Disallow teachers bouncing back into student-only routes
  if (role === "teacher" && (next.startsWith("/student") || next === "/teachers")) return fallback;
  if (role === "student" && (next.startsWith("/teacher") || next.startsWith("/admin"))) return fallback;
  if (role === "teacher_applicant" && (next.startsWith("/admin") || next.startsWith("/teacher/"))) return fallback;
  return next;
}
