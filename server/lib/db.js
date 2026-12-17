import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { Pool } from "pg";

const DEFAULT_LOCAL_DB_PATH = path.resolve(process.cwd(), ".data", "db.json");

function getLocalDbPath() {
  return process.env.TOKENCUT_LOCAL_DB_PATH?.trim() || DEFAULT_LOCAL_DB_PATH;
}

let pgPool = null;
let pgSchemaReady = false;
let localDbQueue = Promise.resolve();

function withLocalDbLock(fn) {
  const next = localDbQueue.then(fn, fn);
  localDbQueue = next.catch(() => {});
  return next;
}

function shouldUsePgSsl(url) {
  if (process.env.PG_SSL === "false") return false;
  if (process.env.PG_SSL === "true") return true;
  if (/sslmode=(require|verify-ca|verify-full)/i.test(url)) return true;
  if (/sslmode=disable/i.test(url)) return false;
  try {
    const host = new URL(url).hostname;
    if (!host || host === "localhost" || host === "127.0.0.1" || !host.includes(".")) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function getPgPool() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return null;
  if (!pgPool) {
    pgPool = new Pool({
      connectionString: url,
      max: 5,
      ssl: shouldUsePgSsl(url) ? { rejectUnauthorized: false } : undefined,
    });
  }
  return pgPool;
}

async function ensurePgSchema(pool) {
  if (pgSchemaReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      workload_lines JSONB NOT NULL,
      audit_result JSONB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY,
      report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      company_name TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT '',
      monthly_spend_band TEXT NOT NULL DEFAULT '',
      intent TEXT NOT NULL DEFAULT 'save_report',
      estimated_monthly_savings NUMERIC(12, 2) NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS daily_llm_usage (
      usage_date TEXT PRIMARY KEY,
      spend_usd NUMERIC(10, 6) NOT NULL DEFAULT 0,
      call_count INTEGER NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  pgSchemaReady = true;
}

async function readLocalDb() {
  try {
    const raw = await fs.readFile(getLocalDbPath(), "utf8");
    const parsed = JSON.parse(raw);
    return {
      reports: parsed.reports ?? {},
      leads: parsed.leads ?? [],
      dailySpend: parsed.dailySpend ?? {},
    };
  } catch {
    return { reports: {}, leads: [], dailySpend: {} };
  }
}

async function writeLocalDb(data) {
  const dbPath = getLocalDbPath();
  await fs.mkdir(path.dirname(dbPath), { recursive: true });
  await fs.writeFile(dbPath, JSON.stringify(data, null, 2), "utf8");
}

export function generateReportId() {
  return `rpt_${crypto.randomBytes(6).toString("base64url")}`;
}

export async function saveReport(workloadLines, audit, explicitId) {
  const id = explicitId || generateReportId();
  const createdAtIso = new Date().toISOString();
  const record = {
    id,
    createdAtIso,
    workloadLines,
    audit,
  };

  const pool = getPgPool();
  if (pool) {
    await ensurePgSchema(pool);
    await pool.query(
      `INSERT INTO reports (id, created_at, workload_lines, audit_result)
       VALUES ($1, $2, $3::jsonb, $4::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [id, createdAtIso, JSON.stringify(workloadLines), JSON.stringify(audit)]
    );
    return record;
  }

  return withLocalDbLock(async () => {
    const db = await readLocalDb();
    if (!db.reports[id]) {
      db.reports[id] = record;
      await writeLocalDb(db);
    }
    return db.reports[id];
  });
}

/**
 * Fetches ONLY public report fields. Email, companyName, and role from the leads
 * table are NEVER queried or returned here.
 */
export async function getPublicReport(id) {
  if (!/^rpt_[A-Za-z0-9_-]{4,32}$/.test(id)) {
    return null;
  }

  const pool = getPgPool();
  if (pool) {
    await ensurePgSchema(pool);
    const result = await pool.query(
      `SELECT id, created_at, workload_lines, audit_result
       FROM reports
       WHERE id = $1
       LIMIT 1`,
      [id]
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      createdAtIso: new Date(row.created_at).toISOString(),
      workloadLines: row.workload_lines,
      audit: row.audit_result,
    };
  }

  const db = await readLocalDb();
  const report = db.reports[id];
  if (!report) return null;

  return {
    id: report.id,
    createdAtIso: report.createdAtIso,
    workloadLines: report.workloadLines,
    audit: report.audit,
  };
}

export async function saveLead(input) {
  const lead = {
    ...input,
    id: `lead_${crypto.randomBytes(6).toString("base64url")}`,
    createdAtIso: new Date().toISOString(),
  };

  const pool = getPgPool();
  if (pool) {
    await ensurePgSchema(pool);
    await pool.query(
      `INSERT INTO leads (
        id, report_id, email, company_name, role, monthly_spend_band, intent, estimated_monthly_savings, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        lead.id,
        lead.reportId,
        lead.email,
        lead.companyName,
        lead.role,
        lead.monthlySpendBand,
        lead.intent,
        lead.estimatedMonthlySavings,
        lead.createdAtIso,
      ]
    );
    return lead;
  }

  return withLocalDbLock(async () => {
    const db = await readLocalDb();
    db.leads.push(lead);
    await writeLocalDb(db);
    return lead;
  });
}

export function createPersistentSpendStore() {
  return {
    async getSpend(utcDate) {
      const pool = getPgPool();
      if (pool) {
        await ensurePgSchema(pool);
        const res = await pool.query(
          `SELECT spend_usd FROM daily_llm_usage WHERE usage_date = $1`,
          [utcDate]
        );
        return res.rows[0] ? Number(res.rows[0].spend_usd) : 0;
      }
      const db = await readLocalDb();
      return db.dailySpend[utcDate]?.spendUsd ?? 0;
    },

    async addSpend(utcDate, amountUsd) {
      const pool = getPgPool();
      if (pool) {
        await ensurePgSchema(pool);
        const res = await pool.query(
          `INSERT INTO daily_llm_usage (usage_date, spend_usd, call_count, updated_at)
           VALUES ($1, GREATEST(0::numeric, $2::numeric), 1, NOW())
           ON CONFLICT (usage_date)
           DO UPDATE SET
             spend_usd = GREATEST(0::numeric, daily_llm_usage.spend_usd + $2::numeric),
             call_count = daily_llm_usage.call_count + 1,
             updated_at = NOW()
           RETURNING spend_usd`,
          [utcDate, amountUsd]
        );
        return Number(res.rows[0]?.spend_usd ?? 0);
      }

      return withLocalDbLock(async () => {
        const db = await readLocalDb();
        const prev = db.dailySpend[utcDate] ?? { spendUsd: 0, callCount: 0 };
        const nextSpend = Math.max(0, prev.spendUsd + amountUsd);
        db.dailySpend[utcDate] = {
          spendUsd: nextSpend,
          callCount: prev.callCount + 1,
        };
        await writeLocalDb(db);
        return nextSpend;
      });
    },
  };
}
