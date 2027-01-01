import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { getDashboardHref } from "@/lib/config/navigation";
import { AdminDashboardClient } from "@/components/dashboards/AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/auth/login?next=/admin/dashboard");
  if (user.role !== "admin") {
    redirect(getDashboardHref(user.role));
  }
  const sp = await searchParams;
  return <AdminDashboardClient initialTab={sp.tab || "overview"} />;
}
