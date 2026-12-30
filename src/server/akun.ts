import { asc, eq } from "drizzle-orm";
import { isUserRole, users } from "@/db/schema";
import { hashPassword, requireRole } from "@/lib/auth";
import { withTenant } from "@/db/tenant";
import { bad, handle, notFound, ok, str } from "@/lib/http";

/** Admin sekolah mengelola akun dengan peran resmi di tenant-nya. */
export async function GET() {
  return handle(async () => {
    const session = await requireRole("admin");
    return withTenant(session.tenantId, async (tx) => {
      const rows = await tx
        .select({
          id: users.id,
          role: users.role,
          name: users.name,
          email: users.email,
          jenjang: users.jenjang,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(asc(users.role), asc(users.name));
      return ok({ daftar: rows });
    });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireRole("admin");
    const body = (await request.json()) as Record<string, unknown>;
    const role = body.role;
    const name = str(body.name).trim();
    const email = str(body.email).trim().toLowerCase();
    const password = str(body.password);
    if (!isUserRole(role)) bad("Peran harus siswa, guru, tenant, atau admin.");
    if (!name || !email) bad("Nama dan email wajib diisi.");
    if (password.length < 8) bad("Kata sandi minimal 8 karakter.");
    return withTenant(session.tenantId, async (tx) => {
      const exists = await tx.select().from(users).where(eq(users.email, email)).limit(1);
      if (exists.length) bad("Email sudah dipakai akun lain.");
      const rows = await tx
        .insert(users)
        .values({
          tenantId: session.tenantId,
          role,
          name,
          email,
          passwordHash: hashPassword(password),
          jenjang: role === "siswa" ? str(body.jenjang, "SD") : null,
        })
        .returning();
      return ok({ akun: { id: rows[0].id, name: rows[0].name, role: rows[0].role } }, 201);
    });
  });
}

export async function PATCH(request: Request) {
  return handle(async () => {
    const session = await requireRole("admin");
    const body = (await request.json()) as Record<string, unknown>;
    const id = str(body.id);
    if (!id) bad("ID akun wajib ada.");
    return withTenant(session.tenantId, async (tx) => {
      const patch: Record<string, unknown> = {};
      if (str(body.name)) patch.name = str(body.name).trim();
      if (str(body.email)) patch.email = str(body.email).trim().toLowerCase();
      if (str(body.password)) {
        if (str(body.password).length < 8) bad("Kata sandi minimal 8 karakter.");
        patch.passwordHash = hashPassword(str(body.password));
      }
      if (body.role !== undefined) {
        if (!isUserRole(body.role)) bad("Peran harus siswa, guru, tenant, atau admin.");
        patch.role = body.role;
      }
      if (str(body.jenjang)) patch.jenjang = str(body.jenjang);
      if (!Object.keys(patch).length) bad("Tidak ada perubahan.");
      const rows = await tx.update(users).set(patch).where(eq(users.id, id)).returning();
      if (!rows[0]) notFound("Akun tidak ditemukan di sekolah Anda.");
      return ok({ akun: { id: rows[0].id, name: rows[0].name, role: rows[0].role } });
    });
  });
}

export async function DELETE(request: Request) {
  return handle(async () => {
    const session = await requireRole("admin");
    const body = (await request.json()) as Record<string, unknown>;
    const id = str(body.id);
    if (!id) bad("ID akun wajib ada.");
    if (id === session.id) bad("Tidak bisa menghapus akun sendiri.");
    if (str(body.konfirmasi).toLowerCase() !== "hapus") bad("Ketik HAPUS untuk mengonfirmasi.");
    return withTenant(session.tenantId, async (tx) => {
      const rows = await tx.delete(users).where(eq(users.id, id)).returning();
      if (!rows[0]) notFound("Akun tidak ditemukan di sekolah Anda.");
      return ok({ hapus: true });
    });
  });
}

