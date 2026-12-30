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

  // Boolean flags & provider mode ONLY — never expose keys, gateway URLs, MCP URLs, or connection strings.
  return NextResponse.json(
    {
      status: ready ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      provider: flags.geminiProvider,
      checks: flags,
      mcpAllowlist: ["search_jobs_by_keyword", "search_jobs_by_resume"],
    },
    { status: ready ? 200 : 200 },
  );
}
