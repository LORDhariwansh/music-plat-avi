import { redirect } from "next/navigation";

export default async function StudentRootRedirect({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const sp = await searchParams;
  redirect(sp.tab ? `/student/dashboard?tab=${encodeURIComponent(sp.tab)}` : "/student/dashboard");
}
