import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { getSession, homePath } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { providerInfo } from "@/lib/ai/adapter";

export default async function LayoutGuru({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "guru") redirect(homePath(session.role));
  const t = (await db.select().from(tenants).where(eq(tenants.id, session.tenantId)).limit(1))[0];
  return (
    <AppShell role="guru" nama={session.name} sekolah={t?.name ?? "Sekolah"} modeAi={providerInfo().mode}>
      {children}
    </AppShell>
  );
}

export const dynamic = "force-dynamic";
