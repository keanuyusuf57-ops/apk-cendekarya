export type AgentId =
  | "mentorAgent"
  | "quizCuratorAgent"
  | "literacyCultureAgent"
  | "moderatorAgent"
  | "progressAnalystAgent";

export type AgentTool =
  | "read_tenant_materials"
  | "web_search"
  | "read_library"
  | "read_culture"
  | "read_mistake_logs";

export type AgentPolicy = {
  id: AgentId;
  systemPrompt: string;
  allowedTools: readonly AgentTool[];
  dailyQuota: number;
};

export type AgentIdentity = {
  tenantId: string;
  userId: string;
};
