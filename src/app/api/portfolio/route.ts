import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { withTenant } from "@/db/tenant";
import { auditLogs, studentPortfolios } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { bad, handle, ok } from "@/lib/http";

const portfolioSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2_000).default(""),
  artifactUrl: z.string().url().refine((value) => value.startsWith("https://")).nullable().optional(),
  visibility: z.enum(["private", "tenant", "public"]).default("private"),
});

export async function GET() {
  return handle(async () => {
    const session = await requireRole("siswa");
    const entries = await withTenant(session.tenantId, async (tx) =>
      tx.select().from(studentPortfolios)
        .where(and(
          eq(studentPortfolios.tenantId, session.tenantId),
          eq(studentPortfolios.studentId, session.id),
        ))
        .orderBy(desc(studentPortfolios.createdAt))
        .limit(100),
    );
    return ok({ entries });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa");
    const parsed = portfolioSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) bad("Karya portofolio tidak valid.");
    const entry = await withTenant(session.tenantId, async (tx) => {
      const [saved] = await tx.insert(studentPortfolios).values({
        tenantId: session.tenantId,
        studentId: session.id,
        title: parsed.data.title,
        description: parsed.data.description,
        artifactUrl: parsed.data.artifactUrl ?? null,
        visibility: parsed.data.visibility,
      }).returning();
      await tx.insert(auditLogs).values({
        tenantId: session.tenantId,
        actorId: session.id,
        actorTenantId: session.tenantId,
        action: "student_portfolio.created",
        resourceType: "student_portfolio",
        resourceId: saved.id,
        details: { visibility: saved.visibility, reviewStatus: saved.reviewStatus },
      });
      return saved;
    });
    return ok({ entry }, 201);
  });
}
