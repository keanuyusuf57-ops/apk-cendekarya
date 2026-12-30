import { and, eq, ilike } from "drizzle-orm";
import { cultureEntries, libraryItems, regionalLanguages } from "@/db/schema";
import { requireRole, HttpError } from "@/lib/auth";
import { bad, handle, notFound, ok } from "@/lib/http";
import { checkActiveExam } from "@/lib/guard";
import { withTenant } from "@/db/tenant";
import { hasModelKey } from "@/lib/ai/adapter";
import {
  explainWithCultureReferences,
  literacyCultureInputSchema,
} from "@/server/agents/literacyCultureAgent";

export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa");
    if (await checkActiveExam(session.id, session.tenantId)) {
      throw new HttpError(403, "Mentor literasi tidak tersedia selama ujian berlangsung.");
    }

    const body = await request.json().catch(() => null) as { query?: unknown } | null;
    const parsedInput = literacyCultureInputSchema.safeParse({ query: body?.query });
    if (!parsedInput.success) bad("Topik atau kata yang ingin dipelajari wajib diisi.");
    const query = parsedInput.data.query;

    const result = await withTenant(session.tenantId, async (tx) => {
      const library = await tx
        .select({
          id: libraryItems.id,
          title: libraryItems.title,
          author: libraryItems.author,
          type: libraryItems.type,
          licenseType: libraryItems.licenseType,
          sourceUrl: libraryItems.sourceUrl,
          excerpt: libraryItems.originalContent,
        })
        .from(libraryItems)
        .where(and(
          eq(libraryItems.tenantId, session.tenantId),
          eq(libraryItems.moderationStatus, "approved"),
          eq(libraryItems.entitlementRequired, false),
          ilike(libraryItems.title, `%${query}%`),
        ))
        .limit(5);
      const culture = await tx
        .select({
          id: cultureEntries.id,
          name: cultureEntries.name,
          category: cultureEntries.category,
          province: cultureEntries.province,
          summary: cultureEntries.summary,
          sourceUrl: cultureEntries.sourceUrl,
        })
        .from(cultureEntries)
        .where(and(
          eq(cultureEntries.tenantId, session.tenantId),
          eq(cultureEntries.reviewStatus, "approved"),
          ilike(cultureEntries.name, `%${query}%`),
        ))
        .limit(5);
      const words = await tx
        .select({
          language: regionalLanguages.language,
          province: regionalLanguages.province,
          word: regionalLanguages.word,
          script: regionalLanguages.script,
          meaning: regionalLanguages.meaning,
          usageExample: regionalLanguages.usageExample,
          sourceUrl: regionalLanguages.sourceUrl,
        })
        .from(regionalLanguages)
        .where(and(
          eq(regionalLanguages.tenantId, session.tenantId),
          eq(regionalLanguages.reviewStatus, "approved"),
          ilike(regionalLanguages.word, `%${query}%`),
        ))
        .limit(5);
      return { library, culture, words };
    });

    if (!result.library.length && !result.culture.length && !result.words.length) {
      notFound("Belum ada bacaan atau referensi budaya terverifikasi untuk topik ini.");
    }

    const sources = [
      ...result.library.map((item) => ({
        id: item.id,
        title: item.title,
        author: item.author,
        kind: item.type,
        license: item.licenseType,
        url: item.sourceUrl,
        excerpt: ["public_domain", "community_original"].includes(item.licenseType)
          ? item.excerpt?.slice(0, 600) ?? ""
          : "",
      })),
      ...result.culture.map((item) => ({
        id: item.id,
        title: item.name,
        kind: item.category,
        province: item.province,
        summary: item.summary,
        url: item.sourceUrl,
      })),
      ...result.words.map((item) => ({
        title: `${item.word} (${item.language})`,
        kind: "regional_language",
        url: item.sourceUrl,
        meaning: item.meaning,
        script: item.script,
        usageExample: item.usageExample,
      })),
    ];

    let response: string | null = null;
    if (hasModelKey()) {
      const context = {
        bacaan: result.library.map((item) => ({
          title: item.title,
          author: item.author,
          license: item.licenseType,
          excerpt: ["public_domain", "community_original"].includes(item.licenseType)
            ? item.excerpt?.slice(0, 700) ?? ""
            : "",
        })),
        budaya: result.culture,
        kosakata: result.words,
      };
      response = await explainWithCultureReferences(
        { tenantId: session.tenantId, userId: session.id },
        `Jelaskan topik "${query}" dengan ringkas untuk siswa. Gunakan hanya referensi yang cocok, parafrase dan jangan menyalin teks karya. Sertakan kosakata atau konteks budaya jika tersedia.`,
        context,
        [
          ...(result.library.length ? ["library" as const] : []),
          ...(result.culture.length || result.words.length ? ["culture" as const] : []),
        ],
      );
    }

    return ok({
      response,
      mode: response ? "model" : "references_only",
      pesan: response ? undefined : "AI belum dikonfigurasi; referensi legal dan terverifikasi tersedia untuk dibaca.",
      sources,
    });
  });
}
