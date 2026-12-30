import { and, eq, gt, ilike, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { withTenant } from "@/db/tenant";
import { libraryEntitlements, libraryItems } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { bad, handle, ok } from "@/lib/http";

const querySchema = z.object({
  type: z.enum(["buku", "majalah", "artikel", "cerpen", "novel"]).optional(),
  jenjang: z.string().trim().min(1).max(30).optional(),
  query: z.string().trim().min(1).max(100).optional(),
});

export async function GET(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa", "guru", "tenant", "admin");
    const params = new URL(request.url).searchParams;
    const parsed = querySchema.safeParse({
      type: params.get("type") ?? undefined,
      jenjang: params.get("jenjang") ?? undefined,
      query: params.get("query") ?? undefined,
    });
    if (!parsed.success) bad("Filter perpustakaan tidak valid.");
    const { type, jenjang, query } = parsed.data;

    return withTenant(session.tenantId, async (tx) => {
      const rows = await tx.select({
        id: libraryItems.id,
        type: libraryItems.type,
        title: libraryItems.title,
        author: libraryItems.author,
        jenjang: libraryItems.jenjang,
        licenseType: libraryItems.licenseType,
        entitlementRequired: libraryItems.entitlementRequired,
        sourceUrl: libraryItems.sourceUrl,
        originalContent: libraryItems.originalContent,
      }).from(libraryItems).where(and(
        eq(libraryItems.tenantId, session.tenantId),
        eq(libraryItems.moderationStatus, "approved"),
        ...(type ? [eq(libraryItems.type, type)] : []),
        ...(jenjang ? [eq(libraryItems.jenjang, jenjang)] : []),
        ...(query ? [ilike(libraryItems.title, `%${query}%`)] : []),
      )).limit(100);

      const restrictedIds = rows
        .filter((item) => item.entitlementRequired)
        .map((item) => item.id);
      const entitledIds = restrictedIds.length
        ? new Set((await tx.select({ itemId: libraryEntitlements.itemId })
          .from(libraryEntitlements)
          .where(and(
            eq(libraryEntitlements.tenantId, session.tenantId),
            eq(libraryEntitlements.userId, session.id),
            inArray(libraryEntitlements.itemId, restrictedIds),
            or(isNull(libraryEntitlements.expiresAt), gt(libraryEntitlements.expiresAt, new Date())),
          ))).map((entitlement) => entitlement.itemId))
        : new Set<string>();

      const items = rows.filter((item) =>
        !item.entitlementRequired || entitledIds.has(item.id)
      ).map(({ originalContent, ...item }) => ({
        ...item,
        content: item.licenseType === "community_original" ? originalContent : null,
      }));
      return ok({ items });
    });
  });
}
