-- PostgreSQL schema for TokenCut by Meterline (compatible with Neon, Supabase, and standard Postgres)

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

CREATE INDEX IF NOT EXISTS idx_leads_report_id ON leads(report_id);
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads(created_at DESC);

CREATE TABLE IF NOT EXISTS daily_llm_usage (
  usage_date TEXT PRIMARY KEY,
  spend_usd NUMERIC(10, 6) NOT NULL DEFAULT 0,
  call_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
