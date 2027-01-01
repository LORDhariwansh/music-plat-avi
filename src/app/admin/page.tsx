import { redirect } from "next/navigation";

export default async function AdminRootRedirect({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const sp = await searchParams;
  redirect(sp.tab ? `/admin/dashboard?tab=${encodeURIComponent(sp.tab)}` : "/admin/dashboard");
}
