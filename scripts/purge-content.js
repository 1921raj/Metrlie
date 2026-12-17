/**
 * Content retention & cleanup utility for TokenCut (local JSON DB or PostgreSQL).
 *
 * Usage:
 *   node scripts/purge-content.js            # Deletes rows/files older than DATA_RETENTION_DAYS (default: 16)
 *   node scripts/purge-content.js --days 16  # Deletes rows/files older than 16 days
 *   node scripts/purge-content.js --all      # Deletes ALL stored reports, leads, spend rows & previews
 */
import { loadLocalEnv } from "../server/lib/env.js";
import {
  getRetentionDays,
  purgeAllContent,
  purgeExpiredContent,
} from "../server/lib/db.js";

loadLocalEnv();

function parseArgs(argv) {
  let all = false;
  let days = getRetentionDays();

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--all") {
      all = true;
    } else if (arg === "--days" && argv[i + 1]) {
      const parsed = Number(argv[++i]);
      if (Number.isFinite(parsed) && parsed > 0) {
        days = Math.floor(parsed);
      }
    }
  }

  return { all, days };
}

async function main() {
  const { all, days } = parseArgs(process.argv.slice(2));
  const summary = all
    ? { mode: "all", ...(await purgeAllContent()) }
    : { mode: "ttl", ...(await purgeExpiredContent(days)) };

  console.log(JSON.stringify({ ok: true, ...summary }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
