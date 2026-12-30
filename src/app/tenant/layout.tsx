import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { AppShell } from "@/components/AppShell";
import { getSession, homePath } from "@/lib/auth";
import { providerInfo } from "@/lib/ai/adapter";

export default async function TenantLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "tenant") redirect(homePath(session.role));
  const tenant = (await db.select({ name: tenants.name }).from(tenants).where(eq(tenants.id, session.tenantId)).limit(1))[0];

  return (
    <AppShell role="tenant" nama={session.name} sekolah={tenant?.name ?? "Lembaga"} modeAi={providerInfo().mode}>
      {children}
    </AppShell>
  );
}

export const dynamic = "force-dynamic";
