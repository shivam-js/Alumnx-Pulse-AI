import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";

/**
 * HARD READ-ONLY MCP ALLOWLIST (Defense-in-Depth).
 * post_job and ANY mutating/unlisted tool are strictly forbidden by hackathon rules.
 */
export const ALLOWED_MCP_TOOLS = Object.freeze([
  "search_jobs_by_keyword",
  "search_jobs_by_resume",
] as const);

export type AllowedMcpTool = (typeof ALLOWED_MCP_TOOLS)[number];

const ALLOWED_TOOL_SET: ReadonlySet<string> = new Set(ALLOWED_MCP_TOOLS);

export class ForbiddenMcpToolError extends Error {
  constructor(toolName: string) {
    super(
      `SECURITY BLOCK: MCP tool "${toolName}" is not in the read-only allowlist (${ALLOWED_MCP_TOOLS.join(", ")}).`,
    );
    this.name = "ForbiddenMcpToolError";
  }
}

export function assertAllowedMcpTool(toolName: string): asserts toolName is AllowedMcpTool {
  if (!ALLOWED_TOOL_SET.has(toolName)) {
    throw new ForbiddenMcpToolError(toolName);
  }
}

export function filterAllowedTools<T extends { name: string }>(tools: T[]): T[] {
  return tools.filter((tool) => ALLOWED_TOOL_SET.has(tool.name));
}

export interface McpInvoker {
  callTool(
    toolName: string,
    args: Record<string, unknown>,
  ): Promise<unknown>;
}

/**
 * Wraps any MCP invoker with mandatory allowlist verification before execution.
 * Exported directly so unit tests prove post_job throws with zero network calls.
 */
export async function invokeAllowedMcpTool(
  invoker: McpInvoker,
  toolName: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  assertAllowedMcpTool(toolName);
  return invoker.callTool(toolName, args);
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`MCP operation "${label}" timed out after ${timeoutMs}ms`)),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function callAlumnxJobsMcp(
  toolName: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  // Block forbidden tools BEFORE loading env or opening any network transport.
  assertAllowedMcpTool(toolName);

  const env = getServerEnv();
  const client = new Client({
    name: "alumnx-pulse-agent",
    version: "1.0.0",
  });

  const transport = new StreamableHTTPClientTransport(new URL(env.ALUMNX_MCP_URL));

  try {
    await withTimeout(client.connect(transport), env.MCP_TIMEOUT_MS, "connect");

    const result = await withTimeout(
      invokeAllowedMcpTool(
        {
          callTool: (name, toolArgs) =>
            client.callTool({ name, arguments: toolArgs }),
        },
        toolName,
        args,
      ),
      env.MCP_TIMEOUT_MS,
      toolName,
    );

    logger.info("MCP read-only tool call succeeded", { toolName });
    return result;
  } catch (err) {
    logger.error("MCP read-only tool call failed", {
      toolName,
      error: err instanceof Error ? err.message : "unknown_mcp_error",
    });
    throw err;
  } finally {
    await client.close().catch(() => undefined);
  }
}
