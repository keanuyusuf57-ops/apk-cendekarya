import { periksaEnv } from "@/lib/env";

export type SearchSource = {
  title: string;
  url: string | null;
  summary: string;
};

type TavilyResponse = {
  answer?: unknown;
  results?: { title?: unknown; url?: unknown; content?: unknown }[];
};

const SEARCH_TIMEOUT_MS = 8_000;

function trustedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host.endsWith(".go.id") || host.endsWith(".ac.id") || host.endsWith(".edu") ||
    host === "kemdikbud.go.id" || host.endsWith(".kemdikbud.go.id") ||
    host === "kemdikdasmen.go.id" || host.endsWith(".kemdikdasmen.go.id");
}

/** Search is optional: without credentials callers can use tenant material instead. */
export async function searchTrustedReferences(query: string): Promise<{
  summary: string;
  sources: SearchSource[];
  mode: "web" | "mock" | "disabled";
}> {
  const env = periksaEnv();
  if (!env.AI_SEARCH_API_KEY) {
    return {
      summary: "",
      sources: [],
      mode: env.NODE_ENV === "production" ? "disabled" : "mock",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);
  try {
    const response = await fetch(env.AI_SEARCH_BASE_URL ?? "https://api.tavily.com/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        api_key: env.AI_SEARCH_API_KEY,
        query: query.slice(0, 400),
        search_depth: "basic",
        max_results: 5,
        include_answer: true,
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Layanan pencarian gagal (${response.status}).`);

    const result = (await response.json()) as TavilyResponse;
    const sources = (result.results ?? [])
      .filter(
        (item): item is { title: string; url: string; content: string } =>
          typeof item.title === "string" &&
          typeof item.url === "string" &&
          typeof item.content === "string",
      )
      .flatMap((item) => {
        try {
          const url = new URL(item.url);
          if (url.protocol !== "https:" || !trustedHost(url.hostname)) return [];
          return [{ title: item.title.slice(0, 200), url: url.toString(), summary: item.content.slice(0, 1_200) }];
        } catch {
          return [];
        }
      });

    return {
      summary: typeof result.answer === "string" ? result.answer.slice(0, 3_000) : "",
      sources,
      mode: "web",
    };
  } finally {
    clearTimeout(timer);
  }
}
