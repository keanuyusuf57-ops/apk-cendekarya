import { NextResponse } from "next/server";
import { HttpError } from "@/lib/auth";
import { TenantError } from "@/db/tenant";

export function ok<T>(data: T, init?: number) {
  return NextResponse.json(data as unknown as Record<string, unknown>, { status: init ?? 200 });
}

export function fail(status: number, message: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof HttpError) return fail(err.status, err.message);
    if (err instanceof TenantError) return fail(err.status, err.message);
    console.error("[api]", err);
    return fail(500, "Terjadi kesalahan di server. Coba lagi.");
  }
}

export function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function num(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function bool(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function bad(message: string): never {
  throw new HttpError(400, message);
}

export function notFound(message = "Data tidak ditemukan."): never {
  throw new HttpError(404, message);
}
