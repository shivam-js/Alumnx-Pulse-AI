import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { conversations } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";

const createSchema = z.object({
  title: z.string().trim().min(1).max(100).optional(),
});

export async function GET() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const rows = await db
    .select({
      id: conversations.id,
      title: conversations.title,
      primaryCategory: conversations.primaryCategory,
      totalInputTokens: conversations.totalInputTokens,
      totalOutputTokens: conversations.totalOutputTokens,
      totalThinkingTokens: conversations.totalThinkingTokens,
      totalCostUsd: conversations.totalCostUsd,
      lastMessageAt: conversations.lastMessageAt,
      createdAt: conversations.createdAt,
    })
    .from(conversations)
    .where(eq(conversations.userId, session.userId))
    .orderBy(desc(conversations.lastMessageAt))
    .limit(50);

  return NextResponse.json({ conversations: rows });
}

export async function POST(req: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const parsed = createSchema.safeParse(body);
  const title = parsed.success && parsed.data.title ? parsed.data.title : "New Chat";

  const db = getDb();
  const [created] = await db
    .insert(conversations)
    .values({ userId: session.userId, title })
    .returning();

  return NextResponse.json({ conversation: created }, { status: 201 });
}
