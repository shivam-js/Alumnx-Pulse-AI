import { describe, expect, it, vi } from "vitest";
import {
  ALLOWED_MCP_TOOLS,
  ForbiddenMcpToolError,
  callAlumnxJobsMcp,
  filterAllowedTools,
  invokeAllowedMcpTool,
} from "@/lib/mcp/client";

describe("MCP Read-Only Allowlist Security", () => {
  it("exposes strictly the two read-only job search tools", () => {
    expect([...ALLOWED_MCP_TOOLS]).toEqual([
      "search_jobs_by_keyword",
      "search_jobs_by_resume",
    ]);
  });

  it("hard-blocks post_job before any network/invoker call executes", async () => {
    const spy = vi.fn().mockResolvedValue({ ok: true });

    await expect(
      invokeAllowedMcpTool({ callTool: spy }, "post_job", { title: "Test" }),
    ).rejects.toThrow(ForbiddenMcpToolError);

    expect(spy).not.toHaveBeenCalled();
  });

  it("hard-blocks post_job in callAlumnxJobsMcp even without env vars configured", async () => {
    await expect(
      callAlumnxJobsMcp("post_job", { title: "Should Never Post" }),
    ).rejects.toThrow(ForbiddenMcpToolError);
  });

  it("blocks unlisted mutating or admin tools", async () => {
    const spy = vi.fn();

    for (const tool of ["delete_job", "apply_to_job", "update_job", "run_sql"]) {
      await expect(invokeAllowedMcpTool({ callTool: spy }, tool, {})).rejects.toThrow(
        ForbiddenMcpToolError,
      );
    }

    expect(spy).not.toHaveBeenCalled();
  });

  it("allows search_jobs_by_keyword and search_jobs_by_resume", async () => {
    const spy = vi.fn().mockResolvedValue({ jobs: [] });

    await invokeAllowedMcpTool({ callTool: spy }, "search_jobs_by_keyword", {
      keyword: "AI Engineer",
    });
    await invokeAllowedMcpTool({ callTool: spy }, "search_jobs_by_resume", {
      resume_text: "Python FastAPI",
    });

    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("strips post_job from discovered MCP tool schemas", () => {
    const discovered = [
      { name: "search_jobs_by_keyword" },
      { name: "post_job" },
      { name: "search_jobs_by_resume" },
      { name: "delete_all_jobs" },
    ];

    expect(filterAllowedTools(discovered).map((t) => t.name)).toEqual([
      "search_jobs_by_keyword",
      "search_jobs_by_resume",
    ]);
  });
});
