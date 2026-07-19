import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { seedDatabase, seedVerifiedManagementStatements } from "@/lib/seed";
import { migrateDatabase } from "@/lib/db/migrations";

let instance: Database.Database | null = null;

export function getDatabase(): Database.Database {
  if (instance) return instance;
  const configuredPath = process.env.DATABASE_PATH ?? "./data/earnings-lab.db";
  const databasePath = path.resolve(process.cwd(), configuredPath);
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  instance = new Database(databasePath);
  instance.pragma("journal_mode = WAL");
  migrateDatabase(instance);
  const schemaPath = path.join(process.cwd(), "src/lib/db/schema.sql");
  instance.exec(fs.readFileSync(schemaPath, "utf8"));
  const { count } = instance.prepare("SELECT COUNT(*) AS count FROM stocks").get() as { count: number };
  if (count === 0) seedDatabase(instance);
  seedVerifiedManagementStatements(instance);
  return instance;
}

export function closeDatabaseForTests() {
  instance?.close();
  instance = null;
}
