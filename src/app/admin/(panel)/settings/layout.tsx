import { redirect } from "next/navigation";

import { requireRole } from "@/lib/auth";

// Ayarlar bölümü yalnızca ADMIN rolüne açıktır. Panel layout'u iki rolü de
// kabul ettiği için bu kontrol burada, sunucu tarafında ayrıca uygulanır
// (menüde gizlemek yetkilendirme sayılmaz).
export default async function AdminSettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await requireRole("ADMIN");
  if (!admin) redirect("/admin");

  return <>{children}</>;
}
