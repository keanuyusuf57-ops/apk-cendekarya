import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { withTenant } from "@/db/tenant";
import { auditLogs, libraryEntitlements, libraryItems, users } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { bad, handle, notFound, ok } from "@/lib/http";

const grantSchema = z.object({
  itemId: z.string().uuid(),
  userId: z.string().uuid(),
  expiresAt: z.string().datetime().optional(),
});

export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireRole("tenant", "admin");
    const parsed = grantSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) bad("Pemberian akses perpustakaan tidak valid.");

    const result = await withTenant(session.tenantId, async (tx) => {
      const [item] = await tx.select({ id: libraryItems.id, entitlementRequired: libraryItems.entitlementRequired })
        .from(libraryItems).where(and(
          eq(libraryItems.id, parsed.data.itemId),
          eq(libraryItems.moderationStatus, "approved"),
        )).limit(1);
      const [member] = await tx.select({ id: users.id, role: users.role })
        .from(users).where(eq(users.id, parsed.data.userId)).limit(1);
      if (!item || !member) notFound("Item atau anggota tidak ditemukan.");
      if (!item.entitlementRequired || !["siswa", "guru"].includes(member.role)) {
        bad("Akses terbatas hanya dapat diberikan untuk karya berlisensi kepada siswa atau guru.");
      }

      const grant = {
        tenantId: session.tenantId,
        itemId: item.id,
        userId: member.id,
        grantedBy: session.id,
        expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
      };
      const [entitlement] = await tx.insert(libraryEntitlements).values(grant)
        .onConflictDoUpdate({
          target: [libraryEntitlements.tenantId, libraryEntitlements.itemId, libraryEntitlements.userId],
          set: { grantedBy: session.id, expiresAt: grant.expiresAt },
        }).returning();
      await tx.insert(auditLogs).values({
        tenantId: session.tenantId,
        actorId: session.id,
        actorTenantId: session.tenantId,
        action: "library_entitlement.granted",
        resourceType: "library_item",
        resourceId: item.id,
        details: { userId: member.id, expiresAt: grant.expiresAt?.toISOString() ?? null },
      });
      return entitlement;
    });
    return ok({ entitlement: result }, 201);
  });
}
