import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { AnalyticsDashboard } from "@/components/dashboard/analytics-dashboard";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  return <AnalyticsDashboard />;
}
