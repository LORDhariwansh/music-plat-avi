import { redirect } from "next/navigation";

export default async function TeacherRootRedirect({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const sp = await searchParams;
  redirect(sp.tab ? `/teacher/dashboard?tab=${encodeURIComponent(sp.tab)}` : "/teacher/dashboard");
}
