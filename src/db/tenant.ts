import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { db } from "@/db";

export type DbLike = NodePgDatabase<Record<string, never>>;

export class TenantError extends Error {
  readonly status = 404;

  constructor() {
    super("Data tidak ditemukan.");
    this.name = "TenantError";
  }
}

/**
 * Semua akses data multi-tenant lewat sini. Di dalam transaksi:
 *  1. SET LOCAL ROLE cendekarya_app  -> peran non-superuser, sehingga RLS aktif
 *  2. SET LOCAL app.tenant_id        -> kebijakan RLS membandingkan tenant_id
 * Baris tenant lain otomatis tak terlihat, tidak peduli apa yang dikirim klien.
 */
export async function withTenant<T>(tenantId: string, fn: (tx: DbLike) => Promise<T>): Promise<T> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenantId)) {
    throw new TenantError();
  }
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql.raw("SET LOCAL ROLE cendekarya_app"));
      await tx.execute(sql`select set_config('app.tenant_id', ${tenantId.toLowerCase()}, true)`);
      await tx.execute(sql`select set_config('app.platform_admin', 'false', true)`);
      const check = (await tx.execute(
        sql`select current_setting('app.tenant_id', true) as tid`,
      )) as unknown as { rows: { tid: string }[] };
      if (check.rows[0]?.tid !== tenantId.toLowerCase()) {
        throw new TenantError();
      }
      return fn(tx as unknown as DbLike);
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "42501" &&
      "message" in error &&
      typeof error.message === "string" &&
      /row-level security/i.test(error.message)
    ) {
      throw new TenantError();
    }
    throw error;
  }
}

/** Akses lintas tenant hanya untuk admin platform yang telah diverifikasi sesi DB. */
export async function withPlatformAdmin<T>(
  tenantId: string,
  fn: (tx: DbLike) => Promise<T>,
): Promise<T> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenantId)) {
    throw new TenantError();
  }
  return db.transaction(async (tx) => {
    await tx.execute(sql.raw("SET LOCAL ROLE cendekarya_app"));
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId.toLowerCase()}, true)`);
    await tx.execute(sql`select set_config('app.platform_admin', 'true', true)`);
    return fn(tx as unknown as DbLike);
  });
}

