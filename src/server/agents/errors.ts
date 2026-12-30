import { HttpError } from "@/lib/auth";

export class AgentUnavailableError extends HttpError {
  constructor() {
    super(503, "Agen AI belum dikonfigurasi untuk format ini. Tambahkan AI_API_KEY atau gunakan fallback esai aman.");
    this.name = "AgentUnavailableError";
  }
}

export class AgentQuotaError extends HttpError {
  constructor() {
    super(429, "Kuota agen AI hari ini sudah habis.");
    this.name = "AgentQuotaError";
  }
}
