import { refreshMarketData } from "../src/lib/market-data/refresh";

async function main() {
  const result = await refreshMarketData({ force: true });
  console.log(JSON.stringify(result, null, 2));
  if (result.refreshed.length === 0 && result.skipped.length === 0) process.exitCode = 1;
}

void main();
