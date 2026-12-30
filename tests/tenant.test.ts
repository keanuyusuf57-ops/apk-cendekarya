import { beforeEach, describe, expect, it, vi } from "vitest";

const mockDatabase = vi.hoisted(() => ({ transaction: vi.fn() }));
vi.mock("@/db", () => ({ db: mockDatabase }));

import { TenantError, withTenant } from "../src/db/tenant";
import { isUserRole } from "../src/db/schema";

const tenantId = "9ac9cba3-28a5-4c12-8d15-99e20e74bd02";

describe("isolasi tenant", () => {
  const tx = { execute: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    mockDatabase.transaction.mockImplementation(async (run) => {
      tx.execute
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({ rows: [{ tid: tenantId }] });
      return run(tx);
    });
  });

  it("mengatur role non-superuser dan tenant di dalam transaksi", async () => {
    const callback = vi.fn().mockResolvedValue("ok");
    await expect(withTenant(tenantId, callback)).resolves.toBe("ok");
    expect(mockDatabase.transaction).toHaveBeenCalledOnce();
    expect(tx.execute).toHaveBeenCalledTimes(4);
    expect(callback).toHaveBeenCalledOnce();
  });

  it("menyembunyikan tenant tidak valid sebagai 404 sebelum query database", async () => {
    await expect(withTenant("bukan-uuid", async () => null)).rejects.toMatchObject({
      status: 404,
    });
    expect(mockDatabase.transaction).not.toHaveBeenCalled();
  });

  it("menerima hanya empat peran resmi", () => {
    expect(["siswa", "guru", "tenant", "admin"].every(isUserRole)).toBe(true);
    expect(isUserRole("superuser")).toBe(false);
  });

  it("mengubah penolakan kebijakan RLS menjadi 404", async () => {
    mockDatabase.transaction.mockImplementationOnce(async (run) => {
      tx.execute.mockRejectedValueOnce(
        Object.assign(new Error("new row violates row-level security policy"), { code: "42501" }),
      );
      return run(tx);
    });
    await expect(withTenant(tenantId, async () => null)).rejects.toMatchObject({
      name: TenantError.name,
      status: 404,
    });
  });
});
