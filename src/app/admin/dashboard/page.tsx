import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SearchConsoleDashboard } from "@/components/admin/SearchConsoleDashboard";

export const metadata: Metadata = {
  title: "Табло",
  robots: { index: false, follow: false },
};

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/admin");

  return <SearchConsoleDashboard />;
}
