import { and, eq, ilike } from "drizzle-orm";
import { z } from "zod";
import { withTenant } from "@/db/tenant";
import { cultureEntries, regionalLanguages } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { bad, handle, ok } from "@/lib/http";

const querySchema = z.object({
  category: z.enum(["rumah_adat", "tarian", "lagu_daerah", "kuliner", "cerita_rakyat", "provinsi"]).optional(),
  province: z.string().trim().min(1).max(100).optional(),
  query: z.string().trim().min(1).max(100).optional(),
});

export async function GET(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa", "guru", "tenant", "admin");
    const params = new URL(request.url).searchParams;
    const parsed = querySchema.safeParse({
      category: params.get("category") ?? undefined,
      province: params.get("province") ?? undefined,
      query: params.get("query") ?? undefined,
    });
    if (!parsed.success) bad("Filter pustaka budaya tidak valid.");
    const { category, province, query } = parsed.data;

    return withTenant(session.tenantId, async (tx) => {
      const entries = await tx.select({
        id: cultureEntries.id,
        category: cultureEntries.category,
        name: cultureEntries.name,
        province: cultureEntries.province,
        summary: cultureEntries.summary,
        content: cultureEntries.content,
        sourceUrl: cultureEntries.sourceUrl,
      }).from(cultureEntries).where(and(
        eq(cultureEntries.tenantId, session.tenantId),
        eq(cultureEntries.reviewStatus, "approved"),
        ...(category ? [eq(cultureEntries.category, category)] : []),
        ...(province ? [eq(cultureEntries.province, province)] : []),
        ...(query ? [ilike(cultureEntries.name, `%${query}%`)] : []),
      )).limit(100);

      const languages = await tx.select({
        id: regionalLanguages.id,
        language: regionalLanguages.language,
        province: regionalLanguages.province,
        word: regionalLanguages.word,
        script: regionalLanguages.script,
        meaning: regionalLanguages.meaning,
        usageExample: regionalLanguages.usageExample,
        sourceUrl: regionalLanguages.sourceUrl,
      }).from(regionalLanguages).where(and(
        eq(regionalLanguages.tenantId, session.tenantId),
        eq(regionalLanguages.reviewStatus, "approved"),
        ...(province ? [eq(regionalLanguages.province, province)] : []),
        ...(query ? [ilike(regionalLanguages.word, `%${query}%`)] : []),
      )).limit(100);

      return ok({ entries, regionalLanguages: languages });
    });
  });
}
