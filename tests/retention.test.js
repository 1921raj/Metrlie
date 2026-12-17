import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  getRetentionDays,
  purgeAllContent,
  purgeExpiredContent,
} from "../server/lib/db.js";

describe("16-day content retention & purge", () => {
  let tmpDir;
  let dbPath;
  let emailsDir;
  let prevDbPath;
  let prevRetention;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "tokencut-retention-"));
    dbPath = path.join(tmpDir, "db.json");
    emailsDir = path.join(tmpDir, "emails");
    await fs.mkdir(emailsDir, { recursive: true });

    prevDbPath = process.env.TOKENCUT_LOCAL_DB_PATH;
    prevRetention = process.env.DATA_RETENTION_DAYS;
    process.env.TOKENCUT_LOCAL_DB_PATH = dbPath;
    delete process.env.DATA_RETENTION_DAYS;
  });

  afterEach(async () => {
    if (prevDbPath === undefined) {
      delete process.env.TOKENCUT_LOCAL_DB_PATH;
    } else {
      process.env.TOKENCUT_LOCAL_DB_PATH = prevDbPath;
    }

    if (prevRetention === undefined) {
      delete process.env.DATA_RETENTION_DAYS;
    } else {
      process.env.DATA_RETENTION_DAYS = prevRetention;
    }

    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("defaults DATA_RETENTION_DAYS to 16", () => {
    expect(getRetentionDays()).toBe(16);
    process.env.DATA_RETENTION_DAYS = "7";
    expect(getRetentionDays()).toBe(7);
  });

  it("deletes reports, leads, spend rows, and email previews older than 16 days while keeping recent ones", async () => {
    const now = new Date("2026-12-17T12:00:00.000Z");
    const dayMs = 24 * 60 * 60 * 1000;
    const oldIso = new Date(now.getTime() - 17 * dayMs).toISOString();
    const recentIso = new Date(now.getTime() - 15 * dayMs).toISOString();

    await fs.writeFile(
      dbPath,
      JSON.stringify({
        reports: {
          rpt_old: { id: "rpt_old", createdAtIso: oldIso, workloadLines: [], audit: {} },
          rpt_keep: { id: "rpt_keep", createdAtIso: recentIso, workloadLines: [], audit: {} },
        },
        leads: [
          { id: "lead_old", reportId: "rpt_old", email: "old@example.com", createdAtIso: oldIso },
          { id: "lead_keep", reportId: "rpt_keep", email: "keep@example.com", createdAtIso: recentIso },
        ],
        dailySpend: {
          "2026-11-30": { spendUsd: 1.5, callCount: 3 },
          "2026-12-02": { spendUsd: 0.25, callCount: 1 },
        },
      }),
      "utf8"
    );

    const oldEmail = path.join(emailsDir, "old.html");
    const keepEmail = path.join(emailsDir, "keep.html");
    await fs.writeFile(oldEmail, "<p>old</p>", "utf8");
    await fs.writeFile(keepEmail, "<p>keep</p>", "utf8");
    await fs.utimes(oldEmail, new Date(oldIso), new Date(oldIso));
    await fs.utimes(keepEmail, new Date(recentIso), new Date(recentIso));

    const result = await purgeExpiredContent(16, now);
    expect(result.retentionDays).toBe(16);
    expect(result.deletedReports).toBe(1);
    expect(result.deletedLeads).toBe(1);
    expect(result.deletedDailyUsage).toBe(1);
    expect(result.deletedEmailPreviews).toBe(1);

    const after = JSON.parse(await fs.readFile(dbPath, "utf8"));
    expect(Object.keys(after.reports)).toEqual(["rpt_keep"]);
    expect(after.leads.map((l) => l.id)).toEqual(["lead_keep"]);
    expect(Object.keys(after.dailySpend)).toEqual(["2026-12-02"]);

    const remainingFiles = await fs.readdir(emailsDir);
    expect(remainingFiles).toEqual(["keep.html"]);
  });

  it("purgeAllContent wipes every report, lead, daily spend record, and preview email", async () => {
    await fs.writeFile(
      dbPath,
      JSON.stringify({
        reports: { rpt_1: { id: "rpt_1", createdAtIso: new Date().toISOString() } },
        leads: [{ id: "lead_1", reportId: "rpt_1", email: "a@b.com", createdAtIso: new Date().toISOString() }],
        dailySpend: { "2026-12-17": { spendUsd: 0.5, callCount: 2 } },
      }),
      "utf8"
    );
    await fs.writeFile(path.join(emailsDir, "msg.html"), "<p>hi</p>", "utf8");

    const wiped = await purgeAllContent();
    expect(wiped).toEqual({
      deletedReports: 1,
      deletedLeads: 1,
      deletedDailyUsage: 1,
      deletedEmailPreviews: 1,
    });

    const after = JSON.parse(await fs.readFile(dbPath, "utf8"));
    expect(after).toEqual({ reports: {}, leads: [], dailySpend: {} });
    expect(await fs.readdir(emailsDir)).toEqual([]);
  });
});
