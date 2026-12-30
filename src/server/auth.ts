import { catatGagal, hapusGagal, terblokir } from "@/lib/batas";
import { skemaMasuk } from "@/lib/validasi";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { tenants, users } from "@/db/schema";
import { clearSessionCookie, getSession, homePath, setSessionCookie, verifyPassword } from "@/lib/auth";
import { DEMO_PASSWORD, ensureSeed } from "@/db/seed";
import { providerInfo } from "@/lib/ai/adapter";
import { isDemoMode, periksaEnv } from "@/lib/env";
import { bad, fail, handle, ok } from "@/lib/http";

export async function GET() {
  return handle(async () => {
    await ensureSeed();
    const session = await getSession();
    const demo = isDemoMode(periksaEnv());
    const akun = !demo ? [] : await db
      .select({
        tenantId: users.tenantId,
        tenantName: tenants.name,
        role: users.role,
        name: users.name,
        email: users.email,
        jenjang: users.jenjang,
      })
      .from(users)
      .innerJoin(tenants, eq(tenants.id, users.tenantId))
      .orderBy(users.tenantId, users.role);
    return ok({
      demoPassword: demo ? DEMO_PASSWORD : undefined,
      mode: providerInfo(),
      session,
      homePath: session ? homePath(session.role) : null,
      akun,
    });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    await ensureSeed();
    const masukan = skemaMasuk.safeParse(await request.json().catch(() => null));
    if (!masukan.success) bad("Email dan kata sandi wajib diisi.");
    const { email, password } = masukan.data;
    if (terblokir(email)) return fail(429, "Terlalu banyak percobaan. Coba lagi dalam 15 menit.");
    const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const user = rows[0];
    if (!user || !verifyPassword(password, user.passwordHash)) {
      catatGagal(email);
      return fail(401, "Email atau kata sandi salah.");
    }
    hapusGagal(email);
    await setSessionCookie(user.id);
    return ok({
      user: { id: user.id, name: user.name, role: user.role, tenantId: user.tenantId },
      homePath: homePath(user.role),
    });
  });
}

export async function DELETE() {
  return handle(async () => {
    await clearSessionCookie();
    return ok({ keluar: true });
  });
}
