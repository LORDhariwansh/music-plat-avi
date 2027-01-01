import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { MarketplaceClient } from "@/components/marketplace/MarketplaceClient";

export const dynamic = "force-dynamic";

export default async function TeachersMarketplacePage() {
  const user = await getSessionUser();
  // "Find Teachers" is strictly a student/guest/admin directory — teachers go to their own studio
  if (user?.role === "teacher") {
    redirect("/teacher/dashboard");
  }
  return <MarketplaceClient />;
}
