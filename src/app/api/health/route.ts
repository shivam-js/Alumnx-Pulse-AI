import { NextResponse } from "next/server";
import { getHealthEnvFlags } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  const flags = getHealthEnvFlags();
  const ready =
    flags.geminiConfigured &&
    flags.mcpConfigured &&
    flags.databaseConfigured &&
    flags.sessionSecretConfigured;

  // Boolean flags ONLY — never expose keys, MCP URLs, or connection strings.
  return NextResponse.json(
    {
      status: ready ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      checks: flags,
      mcpAllowlist: ["search_jobs_by_keyword", "search_jobs_by_resume"],
    },
    { status: ready ? 200 : 200 },
  );
}
