import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { getDashboardHref } from "@/lib/config/navigation";
import { TeacherDashboardClient } from "@/components/dashboards/TeacherDashboardClient";

export const dynamic = "force-dynamic";

export default async function TeacherDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/auth/login?next=/teacher/dashboard");
  if (user.role !== "teacher" && user.role !== "admin") {
    redirect(getDashboardHref(user.role));
  }
  const sp = await searchParams;
  return <TeacherDashboardClient initialTab={sp.tab || "overview"} />;
}
