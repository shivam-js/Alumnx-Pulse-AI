import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { getDb } from "../src/db";
import { modelPricing, users } from "../src/db/schema";
import { DEFAULT_MODEL_PRICING } from "../src/lib/ai/pricing";

async function seed() {
  const db = getDb();

  console.log("Seeding effective-dated Gemini model pricing catalog...");
  for (const rate of DEFAULT_MODEL_PRICING) {
    await db
      .insert(modelPricing)
      .values({
        modelId: rate.modelId,
        effectiveFrom: rate.effectiveFrom,
        effectiveTo: rate.effectiveTo,
        inputPerM: rate.inputPerM.toFixed(6),
        cachedInputPerM: rate.cachedInputPerM.toFixed(6),
        outputPerM: rate.outputPerM.toFixed(6),
        tier: rate.tier,
      })
      .onConflictDoNothing();
  }

  const demoEmail = process.env.DEMO_USER_EMAIL?.trim().toLowerCase();
  const demoPassword = process.env.DEMO_USER_PASSWORD;

  if (demoEmail && demoPassword && demoPassword.length >= 8) {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, demoEmail))
      .limit(1);

    if (existing.length === 0) {
      const passwordHash = await bcrypt.hash(demoPassword, 10);
      await db.insert(users).values({
        email: demoEmail,
        passwordHash,
        name: "Alumnx Evaluator",
        role: "reviewer",
      });
      console.log(`Seeded reviewer account: ${demoEmail}`);
    } else {
      console.log(`Reviewer account already exists: ${demoEmail}`);
    }
  } else {
    console.log(
      "Skipping reviewer seed (set DEMO_USER_EMAIL and DEMO_USER_PASSWORD >= 8 chars in .env.local).",
    );
  }

  console.log("Seed complete.");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
