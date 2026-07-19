import { earningsRefreshExitCode, refreshEarningsEvents } from "../src/lib/earnings/refresh";

async function main() {
  const result = await refreshEarningsEvents();
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = earningsRefreshExitCode(result);
}

void main();
