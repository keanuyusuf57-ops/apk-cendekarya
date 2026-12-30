import type { z } from "zod";
import { fail } from "@/lib/http";

/** Lapisan rute: tolak jenis data yang salah sebelum sampai ke layanan. */
export function periksa(skema: z.ZodType, layanan: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    const teks = await request.clone().text();
    let data: unknown = {};
    try {
      if (teks) data = JSON.parse(teks);
    } catch {
      return fail(400, "Data yang dikirim bukan JSON.");
    }
    const parsed = skema.safeParse(data);
    if (!parsed.success) {
      console.error("[validasi] request ditolak", {
        method: request.method,
        path: new URL(request.url).pathname,
        errors: parsed.error.flatten(),
      });
      return fail(400, "Data yang dikirim tidak sesuai.");
    }
    return layanan(request);
  };
}
