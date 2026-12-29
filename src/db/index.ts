import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  postgresClient?: ReturnType<typeof postgres>;
};

export function getDb() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured.");
  }

  if (!globalForDb.postgresClient) {
    globalForDb.postgresClient = postgres(connectionString, {
      prepare: false, // Safe for Supabase Transaction Pooler / serverless
      max: 10,
      idle_timeout: 20,
      connect_timeout: 10,
    });
  }

  return drizzle(globalForDb.postgresClient, { schema });
}

export type AppDb = ReturnType<typeof getDb>;
