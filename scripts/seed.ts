import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { seedDatabase } from "../src/lib/seed";

const dbPath = path.resolve(process.cwd(), process.env.DATABASE_PATH ?? "./data/earnings-lab.db");
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
const db = new Database(dbPath);
db.exec(fs.readFileSync(path.join(process.cwd(), "src/lib/db/schema.sql"), "utf8"));
seedDatabase(db);
const counts = db.prepare("SELECT (SELECT COUNT(*) FROM stocks) stocks, (SELECT COUNT(*) FROM price_points) prices, (SELECT COUNT(*) FROM earnings_events) events").get();
console.log(JSON.stringify(counts));
db.close();
