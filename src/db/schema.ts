import {
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

export const userRoleEnum = pgEnum("user_role", ["user", "admin", "reviewer"]);
export const messageRoleEnum = pgEnum("message_role", ["user", "assistant", "system"]);
export const feedbackSourceEnum = pgEnum("feedback_source", [
  "HUMAN_PROVIDED",
  "AI_EVALUATED",
]);
export const sentimentEnum = pgEnum("sentiment", ["HAPPY", "NEUTRAL", "NOT_HAPPY"]);
export const usageStatusEnum = pgEnum("usage_status", ["ok", "error"]);
export const mcpToolEnum = pgEnum("mcp_tool", [
  "search_jobs_by_keyword",
  "search_jobs_by_resume",
]);

export interface Citation {
  chunkId: string;
  sectionPath: string;
  score: number;
}

export interface AttachmentMeta {
  resumeId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  status: "parsed" | "rejected" | "deleted";
}

export interface JobCardPayload {
  title: string;
  company: string;
  location: string;
  workMode?: string;
  jobUrl: string;
  matchScore: number;
  fitReason: string;
  matchedSkills: string[];
  missingSkills: string[];
  sourceTool: "search_jobs_by_keyword" | "search_jobs_by_resume";
  upskillTip?: string;
}

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    name: text("name").notNull(),
    role: userRoleEnum("role").default("user").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("users_email_idx").on(table.email)],
);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("New Chat"),
    rollingSummary: text("rolling_summary"),
    primaryCategory: text("primary_category"),
    totalInputTokens: integer("total_input_tokens").notNull().default(0),
    totalOutputTokens: integer("total_output_tokens").notNull().default(0),
    totalThinkingTokens: integer("total_thinking_tokens").notNull().default(0),
    totalCostUsd: numeric("total_cost_usd", { precision: 14, scale: 8 })
      .notNull()
      .default("0"),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("conversations_user_last_idx").on(table.userId, table.lastMessageAt),
    index("conversations_category_idx").on(table.primaryCategory),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    role: messageRoleEnum("role").notNull(),
    content: text("content").notNull(),
    questionCategory: text("question_category"),
    citations: jsonb("citations").$type<Citation[]>().default([]).notNull(),
    attachmentMeta: jsonb("attachment_meta").$type<AttachmentMeta | null>(),
    jobCards: jsonb("job_cards").$type<JobCardPayload[]>().default([]).notNull(),
    abstained: boolean("abstained").default(false).notNull(),
    latencyMs: integer("latency_ms"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("messages_convo_created_idx").on(table.conversationId, table.createdAt)],
);

export const modelPricing = pgTable(
  "model_pricing",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    modelId: text("model_id").notNull(),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    inputPerM: numeric("input_per_m", { precision: 10, scale: 6 }).notNull(),
    cachedInputPerM: numeric("cached_input_per_m", { precision: 10, scale: 6 }).notNull(),
    outputPerM: numeric("output_per_m", { precision: 10, scale: 6 }).notNull(),
    tier: text("tier").default("standard").notNull(),
  },
  (table) => [
    uniqueIndex("model_pricing_unique_idx").on(
      table.modelId,
      table.effectiveFrom,
      table.tier,
    ),
  ],
);

export const usageEvents = pgTable(
  "usage_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    messageId: uuid("message_id").references(() => messages.id, {
      onDelete: "set null",
    }),
    requestId: text("request_id").notNull(),
    stage: text("stage").notNull(),
    modelId: text("model_id").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    cachedTokens: integer("cached_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    thinkingTokens: integer("thinking_tokens").notNull().default(0),
    totalTokens: integer("total_tokens").notNull().default(0),
    inputRatePerM: numeric("input_rate_per_m", { precision: 10, scale: 6 }).notNull(),
    cachedRatePerM: numeric("cached_rate_per_m", { precision: 10, scale: 6 }).notNull(),
    outputRatePerM: numeric("output_rate_per_m", { precision: 10, scale: 6 }).notNull(),
    estimatedCostUsd: numeric("estimated_cost_usd", { precision: 14, scale: 8 }).notNull(),
    latencyMs: integer("latency_ms").notNull().default(0),
    status: usageStatusEnum("status").notNull().default("ok"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("usage_events_convo_idx").on(table.conversationId),
    index("usage_events_message_idx").on(table.messageId),
    index("usage_events_created_stage_idx").on(table.createdAt, table.stage),
  ],
);

export const feedbackEvents = pgTable(
  "feedback_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    messageId: uuid("message_id").references(() => messages.id, {
      onDelete: "cascade",
    }),
    source: feedbackSourceEnum("source").notNull(),
    sentiment: sentimentEnum("sentiment").notNull(),
    confidence: numeric("confidence", { precision: 4, scale: 3 }),
    rationale: text("rationale"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("feedback_convo_source_idx").on(table.conversationId, table.source),
    index("feedback_created_idx").on(table.createdAt),
  ],
);

export const resumes = pgTable(
  "resumes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    parsedProfile: jsonb("parsed_profile").$type<Record<string, unknown> | null>(),
    extractedTextRedacted: text("extracted_text_redacted"),
    isDeleted: boolean("is_deleted").notNull().default(false),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("resumes_user_convo_idx").on(table.userId, table.conversationId)],
);

export const jobRecommendations = pgTable(
  "job_recommendations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    messageId: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    resumeId: uuid("resume_id").references(() => resumes.id, { onDelete: "set null" }),
    sourceTool: mcpToolEnum("source_tool").notNull(),
    title: text("title").notNull(),
    company: text("company").notNull(),
    location: text("location").notNull(),
    jobUrl: text("job_url").notNull(),
    matchScore: integer("match_score").notNull(),
    matchedSkills: jsonb("matched_skills").$type<string[]>().default([]).notNull(),
    missingSkills: jsonb("missing_skills").$type<string[]>().default([]).notNull(),
    fitReason: text("fit_reason").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("job_recs_convo_idx").on(table.conversationId)],
);

export const kbDocuments = pgTable(
  "kb_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: text("title").notNull(),
    sourceLabel: text("source_label").notNull(),
    version: text("version").notNull(),
    contentHash: text("content_hash").notNull(),
    ingestedAt: timestamp("ingested_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("kb_documents_hash_idx").on(table.contentHash)],
);

export const kbChunks = pgTable(
  "kb_chunks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => kbDocuments.id, { onDelete: "cascade" }),
    sectionPath: text("section_path").notNull(),
    content: text("content").notNull(),
    tokenCount: integer("token_count").notNull(),
    // Configured to 768 dims (outputDimensionality=768 with gemini-embedding-001).
    embedding: vector("embedding", { dimensions: 768 }).notNull(),
    ftsVector: tsvector("fts_vector"),
  },
  (table) => [
    index("kb_chunks_doc_idx").on(table.documentId),
    index("kb_chunks_embedding_hnsw_idx").using(
      "hnsw",
      table.embedding.op("vector_cosine_ops"),
    ),
    index("kb_chunks_fts_gin_idx").using("gin", table.ftsVector),
  ],
);
