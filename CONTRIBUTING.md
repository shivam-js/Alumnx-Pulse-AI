# CONTRIBUTING.md — Engineering Standards

Even in a solo hackathon project, clean Git history and disciplined verification gates signal **production-ready FDE standards** to reviewers.

## Commit Convention (Conventional Commits)
Use concise, descriptive commits scoped to the feature:
- `docs: add requirements, tech stack, and architecture blueprints`
- `feat(rag): implement hybrid pgvector + FTS search with RRF`
- `feat(mcp): add read-only allowlist blocking post_job`
- `feat(ui): build WhatsApp-style chat bubbles and token pill`
- `feat(dashboard): separate Human Provided vs AI Evaluated sentiment`
- `test(security): verify post_job throws ForbiddenMcpToolError`
- `fix(pricing): handle Jan 1, 2027 gemini-3.8-flash rate cutover`

## Pre-Commit / Pre-Push Gates
Every push must pass:
1. `npm run typecheck` — zero TypeScript errors (`strict: true`)
2. `npm run lint` — clean ESLint output
3. `npm test` — all unit & security tests green (incl. MCP allowlist test)
4. `npm run build` — clean production build
5. Zero staged secrets (`.env*`, API keys, personal `ALUMNX_MCP_URL`, real resumes)

## Code Rules
- **No magic Gemini calls:** Every LLM/embedding call MUST route through `src/lib/ai/client.ts` so tokens & costs are tracked automatically.
- **No direct MCP fetch:** Every Alumnx Jobs call MUST route through `src/lib/mcp/client.ts` allowlist.
- **No raw HTML rendering:** Never use `dangerouslySetInnerHTML` on LLM or resume output.
- **No unvalidated URLs:** Verify every job link starts with `https://` and came directly from the MCP response payload.
- **Type-safe boundaries:** Validate all external inputs (HTTP bodies, multipart uploads, env vars, MCP responses, LLM JSON) with Zod.
