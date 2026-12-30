/**
 * ADAPTER MODEL (satu-satunya tempat API key dipakai, hanya di server).
 *
 * Bisa dipindah ke Cloudflare Workers AI / provider OpenAI-compatible lain
 * hanya dengan mengubah env: AI_BASE_URL, AI_MODEL, AI_API_KEY.
 * Tidak memakai Gemini API untuk siswa (aturan PRD).
 * Tanpa key -> provider "demo", label "Mode Demo" tampil di UI.
 */
import { periksaEnv } from "@/lib/env";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type ProviderInfo = { mode: "model" | "demo"; provider: string; model: string };

export function providerInfo(): ProviderInfo {
  const env = periksaEnv();
  const key = env.AI_API_KEY ?? env.OPENAI_API_KEY;
  if (key) {
    return {
      mode: "model",
      provider: env.AI_PROVIDER ?? "openai-compatible",
      model: env.AI_MODEL ?? "llama-3.1-8b-instruct",
    };
  }
  return { mode: "demo", provider: "skrip-lokal", model: "cendekarya-demo" };
}

export function hasModelKey(): boolean {
  const env = periksaEnv();
  return Boolean(env.AI_API_KEY ?? env.OPENAI_API_KEY);
}

const TIMEOUT_MS = 20_000;

export async function chat(messages: ChatMessage[], opts?: { temperature?: number; maxTokens?: number }) {
  const env = periksaEnv();
  const key = env.AI_API_KEY ?? env.OPENAI_API_KEY;
  if (!key) {
    throw new Error("AI_API_KEY tidak tersedia");
  }
  const baseUrl = (env.AI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, "");
  const model = env.AI_MODEL ?? "llama-3.1-8b-instruct";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: opts?.temperature ?? 0.3,
        max_tokens: opts?.maxTokens ?? 400,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`model gagal (${res.status}): ${text.slice(0, 200)}`);
    }
    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    return json.choices?.[0]?.message?.content?.trim() ?? "";
  } finally {
    clearTimeout(timer);
  }
}
