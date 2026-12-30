import { and, asc, eq, gte, inArray, sql } from "drizzle-orm";
import {
  aiQuizDrafts,
  financialEntries,
  mistakeLogs,
  tenantSchedules,
  users,
} from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { handle, ok } from "@/lib/http";
import { withTenant } from "@/db/tenant";

export async function GET() {
  return handle(async () => {
    const session = await requireRole("tenant");
    return withTenant(session.tenantId, async (tx) => {
      const roster = await tx
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(and(
          eq(users.tenantId, session.tenantId),
          inArray(users.role, ["guru", "siswa"]),
        ))
        .orderBy(asc(users.role), asc(users.name))
        .limit(250);
      const rosterCounts = await tx
        .select({ role: users.role, count: sql<number>`count(*)::int` })
        .from(users)
        .where(and(
          eq(users.tenantId, session.tenantId),
          inArray(users.role, ["guru", "siswa"]),
        ))
        .groupBy(users.role);

      const jadwal = await tx
        .select({
          id: tenantSchedules.id,
          title: tenantSchedules.title,
          startsAt: tenantSchedules.startsAt,
          endsAt: tenantSchedules.endsAt,
        })
        .from(tenantSchedules)
        .where(and(
          eq(tenantSchedules.tenantId, session.tenantId),
          gte(tenantSchedules.startsAt, new Date()),
        ))
        .orderBy(asc(tenantSchedules.startsAt))
        .limit(10);

      const mistakes = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(mistakeLogs)
        .where(and(eq(mistakeLogs.tenantId, session.tenantId), eq(mistakeLogs.resolved, false)));
      const drafts = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(aiQuizDrafts)
        .where(and(
          eq(aiQuizDrafts.tenantId, session.tenantId),
          eq(aiQuizDrafts.status, "draft_review"),
        ));

      const entries = await tx
        .select({
          accountCode: financialEntries.accountCode,
          debit: sql<string>`coalesce(sum(case when ${financialEntries.direction} = 'debit' then ${financialEntries.amount} else 0 end), 0)`,
          credit: sql<string>`coalesce(sum(case when ${financialEntries.direction} = 'credit' then ${financialEntries.amount} else 0 end), 0)`,
        })
        .from(financialEntries)
        .where(eq(financialEntries.tenantId, session.tenantId))
        .groupBy(financialEntries.accountCode);

      return ok({
        roster,
        jumlahAnggota: {
          guru: rosterCounts.find((member) => member.role === "guru")?.count ?? 0,
          siswa: rosterCounts.find((member) => member.role === "siswa")?.count ?? 0,
        },
        jadwal,
        performa: {
          kesalahanBelumTuntas: mistakes[0]?.count ?? 0,
          drafKuisMenungguTinjauan: drafts[0]?.count ?? 0,
        },
        ringkasanKeuangan: entries.map((entry) => ({
          accountCode: entry.accountCode,
          balance: Math.round((Number(entry.debit) - Number(entry.credit)) * 100) / 100,
        })),
      });
    });
  });
}
