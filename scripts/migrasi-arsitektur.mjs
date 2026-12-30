import { config } from "dotenv";
import pg from "pg";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL wajib tersedia untuk migrasi.");
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

try {
  await client.query("begin");
  await client.query(`
    DO $$
    BEGIN
      IF to_regclass('public.library_items') IS NOT NULL THEN
        ALTER TABLE public.library_items
          DROP CONSTRAINT IF EXISTS library_items_license_check,
          DROP CONSTRAINT IF EXISTS library_items_source_required_check,
          DROP CONSTRAINT IF EXISTS library_items_original_rights_check,
          DROP CONSTRAINT IF EXISTS library_items_partner_entitlement_check;

        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'library_items' AND column_name = 'license'
        ) AND NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'library_items' AND column_name = 'license_type'
        ) THEN
          ALTER TABLE public.library_items RENAME COLUMN license TO license_type;
        END IF;

        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'library_items' AND column_name = 'review_status'
        ) AND NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'library_items' AND column_name = 'moderation_status'
        ) THEN
          ALTER TABLE public.library_items RENAME COLUMN review_status TO moderation_status;
        END IF;

        ALTER TABLE public.library_items
          ADD COLUMN IF NOT EXISTS entitlement_required boolean NOT NULL DEFAULT false;

        UPDATE public.library_items
        SET license_type = CASE license_type
          WHEN 'original_community' THEN 'community_original'
          WHEN 'licensed' THEN 'partner_licensed'
          ELSE license_type
        END
        WHERE license_type IN ('original_community', 'licensed');

        UPDATE public.library_items
        SET entitlement_required = true
        WHERE license_type = 'partner_licensed';

        IF EXISTS (SELECT 1 FROM public.library_items WHERE license_type IS NULL) THEN
          RAISE EXCEPTION 'Ada library_items tanpa lisensi. Tetapkan lisensi dengan benar sebelum migrasi.';
        END IF;

        ALTER TABLE public.library_items
          ALTER COLUMN license_type SET NOT NULL,
          ADD CONSTRAINT library_items_license_check
            CHECK (license_type IN ('public_domain', 'open_access', 'community_original', 'partner_licensed')),
          ADD CONSTRAINT library_items_source_required_check
            CHECK (license_type = 'community_original' OR source_url IS NOT NULL),
          ADD CONSTRAINT library_items_original_rights_check
            CHECK (license_type <> 'community_original' OR rights_confirmed),
          ADD CONSTRAINT library_items_partner_entitlement_check
            CHECK (license_type <> 'partner_licensed' OR entitlement_required);
      END IF;

      IF to_regclass('public.ai_quiz_drafts') IS NOT NULL THEN
        ALTER TABLE public.ai_quiz_drafts
          DROP CONSTRAINT IF EXISTS ai_quiz_drafts_status_check;
        UPDATE public.ai_quiz_drafts SET status = 'draft_review'
          WHERE status = 'draft_pending_review';
        ALTER TABLE public.ai_quiz_drafts
          ALTER COLUMN status SET DEFAULT 'draft_review',
          ADD CONSTRAINT ai_quiz_drafts_status_check
            CHECK (status IN ('draft_review', 'approved', 'rejected'));
      END IF;

      IF to_regclass('public.ai_agent_usage_daily') IS NOT NULL THEN
        UPDATE public.ai_agent_usage_daily SET agent = 'mentorAgent' WHERE agent = 'tutorAgent';
        UPDATE public.ai_agent_usage_daily SET agent = 'moderatorAgent' WHERE agent = 'safetyModeratorAgent';
      END IF;
    END $$;
  `);
  await client.query("commit");
} catch (error) {
  await client.query("rollback");
  throw error;
} finally {
  await client.end();
}

console.log("Migrasi skema lama selesai tanpa menghapus konten.");
