import { sql } from "drizzle-orm";
import { db } from "@/db";

export async function GET(): Promise<Response> {
  const startedAt = performance.now();
  try {
    await db.execute(sql`select 1`);
    return Response.json({
      ok: true,
      database: "connected",
      latencyMs: Math.round(performance.now() - startedAt),
    });
  } catch {
    return Response.json(
      {
        ok: false,
        database: "disconnected",
        latencyMs: Math.round(performance.now() - startedAt),
      },
      { status: 503 },
    );
  }
}

export const dynamic = "force-dynamic";
