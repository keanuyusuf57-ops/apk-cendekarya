import { z } from "zod";
import type { AgentPolicy } from "./contracts";
import type { AgentIdentity, AgentTool } from "./contracts";

export const literacyCultureInputSchema = z.object({
  query: z.string().trim().min(2).max(160),
  jenjang: z.enum(["SD", "SMP", "SMA"]).optional(),
});

export const literacyCultureOutputSchema = z.string().trim().min(1).max(4_000);

export const literacyCultureAgent: AgentPolicy = {
  id: "literacyCultureAgent",
  dailyQuota: 15,
  allowedTools: ["read_library", "read_culture", "web_search"],
  systemPrompt:
    "Bantu literasi, rangkum tanpa menyalin, dan jelaskan kosakata/sejarah budaya daerah dengan bahasa ramah anak. Gunakan hanya referensi yang diberikan dan jelaskan bila informasi tidak tersedia.",
};

export async function explainWithCultureReferences(
  identity: AgentIdentity,
  request: string,
  context: unknown,
  sources: readonly ("library" | "culture" | "web")[],
): Promise<string> {
  const tools: AgentTool[] = sources.map((source) => {
    if (source === "library") return "read_library";
    if (source === "culture") return "read_culture";
    return "web_search";
  });
  const { runAgent } = await import("./orchestrator");
  const response = await runAgent("literacyCultureAgent", identity, request, { context, tools, maxTokens: 700 });
  return literacyCultureOutputSchema.parse(response);
}
