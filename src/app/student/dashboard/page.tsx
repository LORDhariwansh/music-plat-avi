import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { getDashboardHref } from "@/lib/config/navigation";
import { StudentDashboardClient } from "@/components/dashboards/StudentDashboardClient";

export const dynamic = "force-dynamic";

export default async function StudentDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/auth/login?next=/student/dashboard");
  if (user.role !== "student" && user.role !== "admin") {
    redirect(getDashboardHref(user.role));
  }
  const sp = await searchParams;
  return <StudentDashboardClient initialTab={sp.tab || "overview"} />;
}
