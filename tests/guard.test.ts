import { beforeEach, describe, expect, it, vi } from "vitest";

const mockDatabase = vi.hoisted(() => ({ transaction: vi.fn() }));
vi.mock("@/db", () => ({ db: mockDatabase }));

import { checkActiveExam } from "../src/lib/guard";

const tenantId = "9ac9cba3-28a5-4c12-8d15-99e20e74bd02";
const studentId = "1b22e45c-8d1b-4618-b919-c5d5ac80f24f";
const tx = { execute: vi.fn(), select: vi.fn() };
let attemptRows = [
  { id: "attempt-1", status: "berlangsung", expiresAt: new Date(Date.now() + 60_000) },
];

describe("guard ujian", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    attemptRows = [
      { id: "attempt-1", status: "berlangsung", expiresAt: new Date(Date.now() + 60_000) },
    ];
    mockDatabase.transaction.mockImplementation(async (run) => {
      tx.execute
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({ rows: [{ tid: tenantId }] });
      tx.select.mockReturnValue({
        from: () => ({
          where: vi.fn().mockResolvedValue(attemptRows),
        }),
      });
      return run(tx);
    });
  });

  it("mencegah latihan saat percobaan ujian tenant tersebut masih aktif", async () => {
    await expect(checkActiveExam(studentId, tenantId)).resolves.toBe("attempt-1");
    expect(mockDatabase.transaction).toHaveBeenCalledOnce();
  });

  it("tidak memblokir latihan setelah percobaan kedaluwarsa", async () => {
    attemptRows = [
      { id: "attempt-expired", status: "berlangsung", expiresAt: new Date(Date.now() - 10_000) },
    ];
    await expect(checkActiveExam(studentId, tenantId)).resolves.toBeNull();
  });
});
