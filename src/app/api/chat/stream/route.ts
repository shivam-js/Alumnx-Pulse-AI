import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { conversations } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { runChatTurn } from "@/lib/agent/orchestrator";
import { evaluateConversationSentimentAsync } from "@/lib/analytics/evaluator";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const chatSchema = z.object({
  conversationId: z.string().uuid(),
  message: z.string().trim().min(1).max(2000),
});

export async function POST(req: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  const limit = Number(process.env.CHAT_RATE_LIMIT_PER_MIN ?? 20);
  const rl = checkRateLimit(`chat:${session.userId}`, limit, 60_000);
  if (!rl.allowed) {
    return new Response(
      JSON.stringify({ error: `Rate limit reached. Please retry in ${rl.retryAfterSec}s.` }),
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }

  const parsed = chatSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: "Invalid message payload." }), { status: 400 });
  }

  const db = getDb();
  const [convo] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(
      and(
        eq(conversations.id, parsed.data.conversationId),
        eq(conversations.userId, session.userId),
      ),
    )
    .limit(1);

  if (!convo) {
    return new Response(JSON.stringify({ error: "Conversation not found." }), { status: 404 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      try {
        const result = await runChatTurn(
          parsed.data.conversationId,
          parsed.data.message,
          (statusText) => send("status", { text: statusText }),
          { deferEval: true },
        );
        // Deliver the full answer IMMEDIATELY to the UI, then persist AI_EVALUATED
        // sentiment before closing the SSE stream (100% safe on Vercel serverless!).
        send("message", result);
        await evaluateConversationSentimentAsync(
          parsed.data.conversationId,
          result.messageId,
          result.requestId,
        );
        send("done", { ok: true });
      } catch (err) {
        send("error", {
          error:
            err instanceof Error
              ? "Something went wrong while generating the response. Please verify API/DB configuration."
              : "Unexpected server error.",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
