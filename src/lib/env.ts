import { z } from "zod";

const kosongJadiUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const skema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).optional(),
  DATABASE_URL: z.string({ error: "wajib diisi" }).url().refine(
    (value) => value.startsWith("postgres://") || value.startsWith("postgresql://"),
    "harus diawali postgres:// atau postgresql://",
  ),
  SESSION_SECRET: z.string({ error: "wajib diisi" }).trim().min(32, "minimal 32 karakter"),
  DEMO_MODE: z.enum(["true", "false", ""], { error: "isi true atau false" }).optional(),
  AI_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  AI_PROVIDER: z.string().optional(),
  AI_MODEL: z.string().optional(),
  AI_BASE_URL: z.string().url().optional(),
  AI_SEARCH_API_KEY: z.string().optional(),
  AI_SEARCH_BASE_URL: z.string().url().refine((value) => value.startsWith("https://"), "harus menggunakan HTTPS").optional(),
  S3_ENDPOINT: z.preprocess(
    kosongJadiUndefined,
    z.string().url().refine((value) => {
      const endpoint = new URL(value);
      return endpoint.protocol === "https:" ||
        endpoint.hostname === "localhost" ||
        endpoint.hostname === "127.0.0.1" ||
        endpoint.hostname === "::1";
    }, "harus menggunakan HTTPS, kecuali endpoint lokal").optional(),
  ),
  S3_REGION: z.preprocess(kosongJadiUndefined, z.string().trim().min(1).optional()),
  S3_BUCKET: z.preprocess(
    kosongJadiUndefined,
    z.string().trim().min(3).max(63).regex(/^[a-z0-9][a-z0-9.-]*[a-z0-9]$/).optional(),
  ),
  S3_ACCESS_KEY_ID: z.preprocess(kosongJadiUndefined, z.string().trim().min(1).optional()),
  S3_SECRET_ACCESS_KEY: z.preprocess(kosongJadiUndefined, z.string().trim().min(1).optional()),
}).superRefine((env, context) => {
  if (env.NODE_ENV === "production" && env.DEMO_MODE === "true") {
    context.addIssue({
      code: "custom",
      path: ["DEMO_MODE"],
      message: "mode demo tidak boleh aktif di production",
    });
  }
});

/** Gagal saat server menyala, bukan di tengah permintaan pertama. */
export function periksaEnv(sumber: Record<string, string | undefined> = process.env) {
  const hasil = skema.safeParse(sumber);
  if (!hasil.success) {
    const rincian = hasil.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Konfigurasi server tidak valid. ${rincian}`);
  }
  return hasil.data;
}

export function isDemoMode(env: Pick<ReturnType<typeof periksaEnv>, "NODE_ENV" | "DEMO_MODE">): boolean {
  return env.NODE_ENV !== "production" && env.DEMO_MODE !== "false";
}
