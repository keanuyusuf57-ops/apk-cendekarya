import { and, eq, gte, isNull, or } from "drizzle-orm";
import { withTenant } from "@/db/tenant";
import { ecosystemActivities, learningCategories } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { handle, ok } from "@/lib/http";

export async function GET() {
  return handle(async () => {
    const session = await requireRole("siswa", "guru", "tenant", "admin");
    const publishedOnly = session.role === "siswa";
    return withTenant(session.tenantId, async (tx) => {
      const activities = await tx.select({
        id: ecosystemActivities.id,
        title: ecosystemActivities.title,
        description: ecosystemActivities.description,
        startsAt: ecosystemActivities.startsAt,
        endsAt: ecosystemActivities.endsAt,
        status: ecosystemActivities.status,
        category: learningCategories.name,
        domain: learningCategories.domain,
      }).from(ecosystemActivities).leftJoin(
        learningCategories,
        and(
          eq(learningCategories.id, ecosystemActivities.categoryId),
          eq(learningCategories.tenantId, ecosystemActivities.tenantId),
        ),
      ).where(and(
        eq(ecosystemActivities.tenantId, session.tenantId),
        ...(publishedOnly ? [eq(ecosystemActivities.status, "published")] : []),
        or(isNull(ecosystemActivities.endsAt), gte(ecosystemActivities.endsAt, new Date())),
      )).limit(100);
      return ok({ activities });
    });
  });
}
