import { describe, expect, it } from "vitest";
import { isDemoMode, periksaEnv } from "../src/lib/env";

const validEnv = {
  DATABASE_URL: "postgresql://localhost/cendekarya",
  SESSION_SECRET: "a".repeat(32),
};

describe("validasi env", () => {
  it("menolak konfigurasi wajib yang tidak lengkap atau bukan PostgreSQL", () => {
    expect(() => periksaEnv({})).toThrow(/DATABASE_URL.*wajib diisi.*SESSION_SECRET/);
    expect(() => periksaEnv({ ...validEnv, DATABASE_URL: "mysql://localhost/app" })).toThrow(/postgres/);
  });

  it("menolak mode demo saat NODE_ENV production", () => {
    expect(() =>
      periksaEnv({ ...validEnv, NODE_ENV: "production", DEMO_MODE: "true" }),
    ).toThrow(/DEMO_MODE.*mode demo tidak boleh aktif di production/);
  });

  it("menerima konfigurasi produksi tanpa bypass demo", () => {
    expect(periksaEnv({ ...validEnv, NODE_ENV: "production", DEMO_MODE: "false" }).DEMO_MODE).toBe("false");
  });

  it("membiarkan konfigurasi S3 kosong saat fitur lampiran belum dipakai", () => {
    const env = periksaEnv({
      ...validEnv,
      S3_ENDPOINT: "",
      S3_REGION: "",
      S3_BUCKET: "",
      S3_ACCESS_KEY_ID: "",
      S3_SECRET_ACCESS_KEY: "",
    });
    expect(env.S3_ENDPOINT).toBeUndefined();
    expect(env.S3_REGION).toBeUndefined();
  });

  it("mengaktifkan contoh lokal secara default, tetapi tidak di production", () => {
    expect(isDemoMode(periksaEnv({ ...validEnv, NODE_ENV: "development" }))).toBe(true);
    expect(isDemoMode(periksaEnv({ ...validEnv, NODE_ENV: "production", DEMO_MODE: "false" }))).toBe(false);
    expect(isDemoMode(periksaEnv({ ...validEnv, NODE_ENV: "production" }))).toBe(false);
  });
});
