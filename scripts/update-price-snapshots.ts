import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { DEMO_AS_OF, PRICE_AS_OF, PRICE_RETRIEVED_AT, PRICE_SOURCE_SLUGS, STOCKS } from "../src/lib/seed";

const dbPath = path.resolve(process.cwd(), process.env.DATABASE_PATH ?? "./data/earnings-lab.db");
const db = new Database(dbPath);
db.exec(fs.readFileSync(path.join(process.cwd(), "src/lib/db/schema.sql"), "utf8"));

const latestPrice = db.prepare("SELECT close FROM price_points WHERE ticker = ? ORDER BY date DESC LIMIT 1");
const rescalePrices = db.prepare("UPDATE price_points SET close = close * ? WHERE ticker = ?");
const updateStock = db.prepare("UPDATE stocks SET price = ? WHERE ticker = ?");
const upsertObservation = db.prepare(`
  INSERT OR REPLACE INTO market_price_observations
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
`);

db.transaction(() => {
  for (const stock of STOCKS) {
    const ticker = stock[0];
    const close = stock[3];
    const previous = latestPrice.get(ticker) as { close: number } | undefined;
    if (previous && previous.close > 0) rescalePrices.run(close / previous.close, ticker);
    updateStock.run(close, ticker);
    const sourceId = `https://www.macrotrends.net/stocks/charts/${PRICE_SOURCE_SLUGS[ticker]}/stock-price-history`;
    const rawValue = JSON.stringify({ close, currency: "USD" });
    const contentHash = crypto.createHash("sha256").update(`${ticker}:${PRICE_AS_OF}:${rawValue}`).digest("hex");
    upsertObservation.run(
      ticker, close, "USD", PRICE_AS_OF, PRICE_AS_OF, PRICE_RETRIEVED_AT, PRICE_RETRIEVED_AT,
      PRICE_RETRIEVED_AT, "Macrotrends delayed close snapshot", sourceId, rawValue, JSON.stringify(close),
      0.8, contentHash, "DELAYED",
    );
  }
  db.prepare("DELETE FROM source_status WHERE id = 'prices'").run();
  db.prepare("INSERT OR REPLACE INTO source_status VALUES (?,?,?,?,?,?,?,?)").run(
    "price-latest", "Market prices", "Macrotrends delayed close snapshot", "DELAYED", 0, PRICE_RETRIEVED_AT,
    "Split-adjusted July 17, 2026 regular-session closes, manually verified and stored with source URLs.", "MARKET_DATA_API_KEY",
  );
  db.prepare("INSERT OR REPLACE INTO source_status VALUES (?,?,?,?,?,?,?,?)").run(
    "price-history", "Market price history", "Demo price generator", "DEMO", 0, DEMO_AS_OF,
    "Deterministic five-year series for interface and calculation testing; not historical market truth.", "MARKET_DATA_API_KEY",
  );
})();

const result = db.prepare(`
  SELECT s.ticker, p.close, p.as_of, p.status
  FROM stocks s JOIN market_price_observations p ON p.ticker = s.ticker
  ORDER BY s.ticker
`).all();
console.log(JSON.stringify(result));
db.close();
