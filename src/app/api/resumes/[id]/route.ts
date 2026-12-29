import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { resumes } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";

const uuidSchema = z.string().uuid();

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid resume ID" }, { status: 400 });
  }

  const db = getDb();
  const [purged] = await db
    .update(resumes)
    .set({
      parsedProfile: null,
      extractedTextRedacted: null,
      isDeleted: true,
      deletedAt: new Date(),
    })
    .where(and(eq(resumes.id, id), eq(resumes.userId, session.userId)))
    .returning({ id: resumes.id });

  if (!purged) return NextResponse.json({ error: "Resume not found" }, { status: 404 });

  return NextResponse.json({ ok: true, message: "Your resume data has been permanently purged." });
}
