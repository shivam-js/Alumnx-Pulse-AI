import type { Citation, JobCardPayload } from "@/db/schema";

export interface AttachmentMeta {
  resumeId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  status: "uploading" | "parsed" | "rejected" | "deleted";
}

export interface UiConversation {
  id: string;
  title: string;
  primaryCategory: string | null;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalThinkingTokens: number;
  totalCostUsd: string | number;
  lastMessageAt: string;
}

export interface UiUsageEvent {
  id?: string;
  messageId?: string | null;
  stage: string;
  modelId: string;
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  totalTokens: number;
  estimatedCostUsd: string | number;
  latencyMs: number;
}

export interface UiFeedback {
  messageId: string | null;
  source: "HUMAN_PROVIDED" | "AI_EVALUATED";
  sentiment: "HAPPY" | "NEUTRAL" | "NOT_HAPPY";
  confidence?: string | number | null;
  rationale?: string | null;
}

export interface UiMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  questionCategory?: string | null;
  citations?: Citation[];
  attachmentMeta?: AttachmentMeta | null;
  jobCards?: JobCardPayload[];
  abstained?: boolean;
  latencyMs?: number | null;
  createdAt: string;
}

export interface UiActiveResume {
  id: string;
  filename: string;
  sizeBytes: number;
}
