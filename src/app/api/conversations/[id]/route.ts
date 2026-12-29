import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { conversations, feedbackEvents, messages, resumes, usageEvents } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";

const uuidSchema = z.string().uuid();
const patchSchema = z.object({ title: z.string().trim().min(1).max(100) });

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid conversation ID" }, { status: 400 });
  }

  const db = getDb();
  const [convo] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, id))
    .limit(1);

  if (!convo) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isPrivileged = session.role === "admin" || session.role === "reviewer";
  if (convo.userId !== session.userId && !isPrivileged) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [msgRows, usageRows, feedbackRows, resumeRows] = await Promise.all([
    db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, id))
      .orderBy(asc(messages.createdAt)),
    db
      .select()
      .from(usageEvents)
      .where(eq(usageEvents.conversationId, id))
      .orderBy(asc(usageEvents.createdAt)),
    db
      .select()
      .from(feedbackEvents)
      .where(eq(feedbackEvents.conversationId, id)),
    db
      .select({
        id: resumes.id,
        filename: resumes.filename,
        sizeBytes: resumes.sizeBytes,
        isDeleted: resumes.isDeleted,
        createdAt: resumes.createdAt,
      })
      .from(resumes)
      .where(and(eq(resumes.conversationId, id), eq(resumes.isDeleted, false))),
  ]);

  return NextResponse.json({
    conversation: convo,
    messages: msgRows,
    usageEvents: usageRows,
    feedbackEvents: feedbackRows,
    activeResume: resumeRows[0] ?? null,
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid conversation ID" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid title" }, { status: 400 });
  }

  const db = getDb();
  const [updated] = await db
    .update(conversations)
    .set({ title: parsed.data.title })
    .where(and(eq(conversations.id, id), eq(conversations.userId, session.userId)))
    .returning();

  if (!updated) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ conversation: updated });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid conversation ID" }, { status: 400 });
  }

  const db = getDb();
  const [deleted] = await db
    .delete(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.userId, session.userId)))
    .returning({ id: conversations.id });

  if (!deleted) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
