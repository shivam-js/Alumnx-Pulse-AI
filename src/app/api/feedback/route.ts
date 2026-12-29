import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { conversations, feedbackEvents, messages } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";

const feedbackSchema = z.object({
  conversationId: z.string().uuid(),
  messageId: z.string().uuid(),
  sentiment: z.enum(["HAPPY", "NEUTRAL", "NOT_HAPPY"]),
  comment: z.string().trim().max(300).optional(),
});

export async function POST(req: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = feedbackSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid feedback payload." }, { status: 400 });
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

  if (!convo) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });

  const [msg] = await db
    .select({ id: messages.id })
    .from(messages)
    .where(
      and(
        eq(messages.id, parsed.data.messageId),
        eq(messages.conversationId, parsed.data.conversationId),
      ),
    )
    .limit(1);

  if (!msg) return NextResponse.json({ error: "Message not found." }, { status: 404 });

  // Replace only previous HUMAN_PROVIDED rating; keep AI_EVALUATED intact for agreement tracking!
  await db
    .delete(feedbackEvents)
    .where(
      and(
        eq(feedbackEvents.messageId, parsed.data.messageId),
        eq(feedbackEvents.source, "HUMAN_PROVIDED"),
      ),
    );

  const [saved] = await db
    .insert(feedbackEvents)
    .values({
      conversationId: parsed.data.conversationId,
      messageId: parsed.data.messageId,
      source: "HUMAN_PROVIDED",
      sentiment: parsed.data.sentiment,
      rationale: parsed.data.comment ?? null,
    })
    .returning();

  return NextResponse.json({ feedback: saved }, { status: 201 });
}
