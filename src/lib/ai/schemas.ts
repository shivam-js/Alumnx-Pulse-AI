import { z } from "zod";

export const QUESTION_CATEGORIES = [
  "Programs & Courses",
  "Job Opportunities",
  "Admission & Cohorts",
  "Resume Review",
  "Career Guidance",
  "Founders & About",
  "Others",
] as const;

export const QuestionCategorySchema = z.enum(QUESTION_CATEGORIES);
export type QuestionCategory = z.infer<typeof QuestionCategorySchema>;

export const IntentRouteSchema = z.object({
  intent: z.enum([
    "kb_qa",
    "job_search_keyword",
    "resume_followup",
    "smalltalk",
    "out_of_scope",
  ]),
  rewrittenQuery: z.string().min(1),
  keywordQuery: z.string().optional(),
  questionCategory: QuestionCategorySchema,
  confidence: z.number().min(0).max(1),
});
export type IntentRoute = z.infer<typeof IntentRouteSchema>;

export const ResumeProfileSchema = z.object({
  candidateSummary: z.string().min(1),
  skills: z.array(z.string()).default([]),
  tools: z.array(z.string()).default([]),
  experienceYears: z.number().min(0).max(60).nullable(),
  seniority: z.enum(["intern", "entry", "mid", "senior", "lead", "unknown"]),
  targetRoles: z.array(z.string()).default([]),
  domains: z.array(z.string()).default([]),
  education: z.array(z.string()).default([]),
  certifications: z.array(z.string()).default([]),
  preferredLocations: z.array(z.string()).default([]),
  remotePreference: z.enum(["remote", "hybrid", "onsite", "any"]),
  searchKeywords: z.array(z.string()).min(1).max(3),
});
export type ResumeProfile = z.infer<typeof ResumeProfileSchema>;

export const JobRerankItemSchema = z.object({
  index: z.number().int().min(0),
  llmScore: z.number().min(0).max(100),
  fitReason: z.string().min(1).max(240),
  matchedSkills: z.array(z.string()).max(8),
  missingSkills: z.array(z.string()).max(6),
});

export const JobRerankResponseSchema = z.object({
  rankedJobs: z.array(JobRerankItemSchema),
  overallAdvice: z.string().max(400),
});
export type JobRerankResponse = z.infer<typeof JobRerankResponseSchema>;

export const SentimentEvalSchema = z.object({
  sentiment: z.enum(["HAPPY", "NEUTRAL", "NOT_HAPPY"]),
  confidence: z.number().min(0).max(1),
  rationale: z.string().min(1).max(240),
  questionCategory: QuestionCategorySchema,
});
export type SentimentEval = z.infer<typeof SentimentEvalSchema>;
