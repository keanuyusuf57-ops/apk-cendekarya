import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * Row-Level Security per tenant. Semua tabel milik tenant punya kebijakan:
 * baris hanya terlihat bila tenant_id = current_setting('app.tenant_id').
 * Koneksi aplikasi memakai peran non-superuser `cendekarya_app` di dalam
 * transaksi (lihat src/db/tenant.ts) supaya kebijakan ini benar-benar aktif.
 */
const TENANT_TABLES = [
  "users", "classes", "enrollments", "materials", "questions", "assignments",
  "submissions", "exams", "exam_attempts", "exam_events", "practice_logs",
  "tutor_sessions", "tutor_messages", "ai_usage_daily", "tutor_reports",
  "ai_drafts", "import_jobs", "audit_logs", "financial_journals",
  "financial_entries", "payouts", "learning_categories", "subjects",
  "tenant_verifications", "tenant_schedules", "mistake_logs",
  "student_portfolios", "ecosystem_activities", "daily_reflections",
  "ai_quiz_drafts", "ai_agent_usage_daily", "culture_entries",
  "regional_languages", "creative_challenges", "creative_submissions",
  "library_items", "library_entitlements", "focus_sessions",
];
const APPEND_ONLY_TABLES = ["audit_logs", "financial_journals", "financial_entries", "payouts"];

export async function ensureRls(): Promise<{ applied: string[]; errors: string[] }> {
  const applied: string[] = [];
  const errors: string[] = [];
  const run = async (statement: string, label: string) => {
    try {
      await db.execute(sql.raw(statement));
      applied.push(label);
    } catch (err) {
      errors.push(`${label}: ${err instanceof Error ? err.message : "gagal"}`);
    }
  };

  await run(
    `DO $$ BEGIN
       IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cendekarya_app') THEN
         CREATE ROLE cendekarya_app NOLOGIN;
       END IF;
     END $$;`,
    "buat peran cendekarya_app",
  );
  await run(
    `GRANT USAGE ON SCHEMA public TO cendekarya_app;
     GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO cendekarya_app;
     ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO cendekarya_app;`,
    "hak akses peran",
  );
  await run(
    `DO $$ BEGIN
       EXECUTE format('GRANT cendekarya_app TO %I', session_user);
     END $$;`,
    "keanggotaan peran aplikasi",
  );

  for (const table of TENANT_TABLES) {
    await run(
      `ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;
       ALTER TABLE ${table} FORCE ROW LEVEL SECURITY;
       DROP POLICY IF EXISTS tenant_isolation ON ${table};
       CREATE POLICY tenant_isolation ON ${table}
         USING (
           current_setting('app.platform_admin', true) = 'true'
           OR tenant_id = current_setting('app.tenant_id', true)::uuid
         )
         WITH CHECK (
           current_setting('app.platform_admin', true) = 'true'
           OR tenant_id = current_setting('app.tenant_id', true)::uuid
         );`,
      `RLS ${table}`,
    );
  }
  await run(
    `CREATE OR REPLACE FUNCTION reject_append_only_mutation() RETURNS trigger
       LANGUAGE plpgsql AS $$
       BEGIN
         RAISE EXCEPTION 'append-only record cannot be changed';
       END $$;`,
    "fungsi append-only",
  );
  for (const table of APPEND_ONLY_TABLES) {
    await run(
      `DROP TRIGGER IF EXISTS ${table}_append_only ON ${table};
       CREATE TRIGGER ${table}_append_only
         BEFORE UPDATE OR DELETE ON ${table}
         FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();
       REVOKE UPDATE, DELETE ON ${table} FROM cendekarya_app;`,
      `append-only ${table}`,
    );
  }
  await run(
    `CREATE OR REPLACE FUNCTION enforce_balanced_financial_journal() RETURNS trigger
       LANGUAGE plpgsql AS $$
       DECLARE
         target_journal uuid;
         entry_count bigint;
         debit_total numeric;
         credit_total numeric;
       BEGIN
         IF TG_TABLE_NAME = 'financial_journals' THEN
           target_journal := NEW.id;
         ELSE
           target_journal := NEW.journal_id;
         END IF;
         SELECT count(*),
                coalesce(sum(amount) FILTER (WHERE direction = 'debit'), 0),
                coalesce(sum(amount) FILTER (WHERE direction = 'credit'), 0)
           INTO entry_count, debit_total, credit_total
           FROM financial_entries
          WHERE journal_id = target_journal;
         IF entry_count < 2 OR debit_total <= 0 OR debit_total <> credit_total THEN
           RAISE EXCEPTION 'financial journal must have balanced double-entry lines'
             USING ERRCODE = '23514';
         END IF;
         RETURN NULL;
       END $$;
     DROP TRIGGER IF EXISTS financial_journals_balanced ON financial_journals;
     CREATE CONSTRAINT TRIGGER financial_journals_balanced
       AFTER INSERT ON financial_journals DEFERRABLE INITIALLY DEFERRED
       FOR EACH ROW EXECUTE FUNCTION enforce_balanced_financial_journal();
     DROP TRIGGER IF EXISTS financial_entries_balanced ON financial_entries;
     CREATE CONSTRAINT TRIGGER financial_entries_balanced
       AFTER INSERT ON financial_entries DEFERRABLE INITIALLY DEFERRED
       FOR EACH ROW EXECUTE FUNCTION enforce_balanced_financial_journal();`,
    "keseimbangan jurnal keuangan",
  );
  return { applied, errors };
}

export async function rlsStatus(): Promise<{ table: string; policies: string[]; forced: boolean }[]> {
  const res = (await db.execute(sql`
    select c.relname as table,
           coalesce(array_agg(p.polname) filter (where p.polname is not null), '{}') as policies,
           c.relforcerowsecurity as forced
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    left join pg_policy p on p.polrelid = c.oid
    where n.nspname = 'public' and c.relkind = 'r' and c.relname in ('tenants', ${sql.raw(`'${TENANT_TABLES.join("','")}'`)})
    group by c.relname, c.relrowsecurity, c.relforcerowsecurity
    order by c.relname
  `)) as unknown as { rows: { table: string; policies: string[]; forced: boolean }[] };
  return res.rows;
}
