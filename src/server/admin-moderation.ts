import { and, eq } from "drizzle-orm";
import { z } from "zod";
import {
  auditLogs,
  cultureEntries,
  creativeSubmissions,
  libraryItems,
  regionalLanguages,
  studentPortfolios,
  tenants,
  users,
} from "@/db/schema";
import { HttpError, requirePlatformAdmin } from "@/lib/auth";
import { bad, handle, notFound, ok } from "@/lib/http";
import { withPlatformAdmin } from "@/db/tenant";

const reviewSchema = z.object({
  resource: z.enum([
    "teacher",
    "tenant",
    "culture_entry",
    "regional_language",
    "library_item",
    "creative_submission",
    "student_portfolio",
  ]),
  id: z.string().uuid(),
  status: z.enum(["approved", "rejected"]),
  note: z.string().trim().max(1_000).optional(),
});

export async function GET() {
  return handle(async () => {
    const admin = await requirePlatformAdmin();
    return withPlatformAdmin(admin.tenantId, async (tx) => {
      const [teachers, tenantAccounts, culture, languages, library, submissions, portfolios] =
        await Promise.all([
          tx.select({
            id: users.id,
            tenantId: users.tenantId,
            name: users.name,
            email: users.email,
            teacherVerificationStatus: users.teacherVerificationStatus,
            createdAt: users.createdAt,
          }).from(users).where(and(eq(users.role, "guru"), eq(users.teacherVerificationStatus, "pending"))).limit(100),
          tx.select().from(tenants).where(eq(tenants.verificationStatus, "pending")).limit(100),
          tx.select().from(cultureEntries).where(eq(cultureEntries.reviewStatus, "pending_review")).limit(100),
          tx.select().from(regionalLanguages).where(eq(regionalLanguages.reviewStatus, "pending_review")).limit(100),
          tx.select().from(libraryItems).where(eq(libraryItems.moderationStatus, "pending_review")).limit(100),
          tx.select().from(creativeSubmissions).where(eq(creativeSubmissions.reviewStatus, "pending_review")).limit(100),
          tx.select().from(studentPortfolios).where(eq(studentPortfolios.reviewStatus, "pending_review")).limit(100),
        ]);
      return ok({
        teachers,
        tenants: tenantAccounts,
        cultureEntries: culture,
        regionalLanguages: languages,
        libraryItems: library,
        creativeSubmissions: submissions,
        studentPortfolios: portfolios,
      });
    });
  });
}

export async function PATCH(request: Request) {
  return handle(async () => {
    const admin = await requirePlatformAdmin();
    const parsed = reviewSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) bad("Permintaan moderasi tidak valid.");
    const { resource, id, status, note } = parsed.data;

    const result = await withPlatformAdmin(admin.tenantId, async (tx) => {
      let tenantId: string | undefined;
      const resourceType = resource;
      const reviewStatus = status === "approved" ? "verified" : "rejected";

      switch (resource) {
        case "teacher": {
          const [row] = await tx
            .update(users)
            .set({
              teacherVerificationStatus: reviewStatus,
              teacherVerifiedAt: status === "approved" ? new Date() : null,
            })
            .where(and(
              eq(users.id, id),
              eq(users.role, "guru"),
              eq(users.teacherVerificationStatus, "pending"),
            ))
            .returning({ tenantId: users.tenantId });
          tenantId = row?.tenantId;
          break;
        }
        case "tenant": {
          const [row] = await tx
            .update(tenants)
            .set({
              verificationStatus: reviewStatus,
              verifiedAt: status === "approved" ? new Date() : null,
            })
            .where(and(eq(tenants.id, id), eq(tenants.verificationStatus, "pending")))
            .returning({ id: tenants.id });
          tenantId = row?.id;
          break;
        }
        case "culture_entry": {
          const [row] = await tx.update(cultureEntries).set({ reviewStatus: status })
            .where(and(eq(cultureEntries.id, id), eq(cultureEntries.reviewStatus, "pending_review")))
            .returning({ tenantId: cultureEntries.tenantId });
          tenantId = row?.tenantId;
          break;
        }
        case "regional_language": {
          const [row] = await tx.update(regionalLanguages).set({ reviewStatus: status })
            .where(and(eq(regionalLanguages.id, id), eq(regionalLanguages.reviewStatus, "pending_review")))
            .returning({ tenantId: regionalLanguages.tenantId });
          tenantId = row?.tenantId;
          break;
        }
        case "library_item": {
          const [row] = await tx.update(libraryItems).set({ moderationStatus: status })
            .where(and(eq(libraryItems.id, id), eq(libraryItems.moderationStatus, "pending_review")))
            .returning({ tenantId: libraryItems.tenantId });
          tenantId = row?.tenantId;
          break;
        }
        case "creative_submission": {
          const [row] = await tx.update(creativeSubmissions).set({ reviewStatus: status })
            .where(and(eq(creativeSubmissions.id, id), eq(creativeSubmissions.reviewStatus, "pending_review")))
            .returning({ tenantId: creativeSubmissions.tenantId });
          tenantId = row?.tenantId;
          break;
        }
        case "student_portfolio": {
          const [row] = await tx.update(studentPortfolios).set({ reviewStatus: status })
            .where(and(eq(studentPortfolios.id, id), eq(studentPortfolios.reviewStatus, "pending_review")))
            .returning({ tenantId: studentPortfolios.tenantId });
          tenantId = row?.tenantId;
          break;
        }
      }

      if (!tenantId) notFound("Item moderasi tidak ditemukan atau sudah ditinjau.");
      const [audit] = await tx.insert(auditLogs).values({
        tenantId,
        actorId: admin.id,
        actorTenantId: admin.tenantId,
        action: `${resourceType}.${status}`,
        resourceType,
        resourceId: id,
        details: { note: note ?? null },
      }).returning({ id: auditLogs.id });
      if (!audit) throw new HttpError(500, "Catatan audit moderasi gagal disimpan.");
      return { id, resource, status, auditId: audit.id };
    });
    return ok(result);
  });
}
