import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import { openDatabase, type SqliteDb } from '../src/db/client.js';
import { runSeed } from '../src/db/seed.js';
import { createApp } from '../src/app.js';

describe('Express API endpoints integration tests', () => {
  let db: SqliteDb;
  let server: http.Server;
  let baseUrl: string;

  before(async () => {
    db = openDatabase(':memory:');
    runSeed(db);
    const app = createApp(db);
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    db.close();
  });

  it('GET /api/health reports deterministic_only AI mode', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { status: string; ai: { provider: string; serverAiEnabled: boolean } };
    assert.equal(body.status, 'ok');
    assert.equal(body.ai.provider, 'deterministic_only');
    assert.equal(body.ai.serverAiEnabled, false);
  });

  it('GET /api/meta/filters returns 3 months, 38 districts, 3 grants', async () => {
    const res = await fetch(`${baseUrl}/api/meta/filters`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      months: string[];
      districts: string[];
      grants: unknown[];
      riskThresholds: { onTrackMinPct: number; behindMinPct: number; atRiskMinPct: number };
    };
    assert.deepEqual(body.months, ['2025-07', '2025-08', '2025-09']);
    assert.equal(body.districts.length, 38);
    assert.equal(body.grants.length, 3);
    assert.deepEqual(body.riskThresholds, { onTrackMinPct: 75, behindMinPct: 60, atRiskMinPct: 35 });
  });

  it('GET /api/dashboard/overview returns verified KPIs and null MoM for July', async () => {
    const julRes = await fetch(`${baseUrl}/api/dashboard/overview?month=2025-07`);
    assert.equal(julRes.status, 200);
    const jul = (await julRes.json()) as any;
    assert.equal(jul.scope, 'overall_program');
    assert.equal(jul.previousMonth, null);
    assert.equal(jul.kpis.totalSchools, 2300);
    assert.equal(jul.kpis.attendanceRate.valuePct, 43.46);
    assert.equal(jul.kpis.attendanceRate.mom.deltaPp, null);

    const sepRes = await fetch(`${baseUrl}/api/dashboard/overview?month=2025-09`);
    assert.equal(sepRes.status, 200);
    const sep = (await sepRes.json()) as any;
    assert.equal(sep.kpis.participationRate.valuePct, 92.13);
    assert.equal(sep.kpis.evidenceSubmissionRate.valuePct, 75.39);
    assert.equal(sep.kpis.attendanceRate.valuePct, 60.59);
    assert.equal(sep.kpis.attendanceRate.mom.deltaPp, 8.54);
    assert.equal(sep.kpis.overallRiskStatus, 'Behind');
  });

  it('GET /api/dashboard/trends returns 3-month progression', async () => {
    const res = await fetch(`${baseUrl}/api/dashboard/trends`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { months: Array<{ month: string; attendancePct: number }> };
    assert.equal(body.months.length, 3);
    assert.deepEqual(
      body.months.map((m) => m.attendancePct),
      [43.46, 52.05, 60.59]
    );
  });

  it('GET /api/geography/performance supports district/block and minSchools filtering', async () => {
    const res = await fetch(
      `${baseUrl}/api/geography/performance?month=2025-09&level=district&minSchools=10&sortBy=attendancePct&order=desc`
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as any;
    assert.equal(body.scope, 'overall_program');
    assert.equal(body.totalGeographiesBeforeMinFilter, 38);
    assert.ok(body.rows.every((r: any) => r.schoolCount >= 10));
    assert.equal(body.topPerformers.length, 5);
    assert.equal(body.bottomPerformers.length, 5);

    const blocksRes = await fetch(`${baseUrl}/api/geography/performance?month=2025-09&level=block`);
    assert.equal(blocksRes.status, 200);
    const blocks = (await blocksRes.json()) as any;
    assert.equal(blocks.totalGeographiesBeforeMinFilter, 395);
  });

  it('GET /api/grants/* separates grant scope and serves performance, finance, and evidence', async () => {
    const listRes = await fetch(`${baseUrl}/api/grants`);
    assert.equal(listRes.status, 200);
    const list = (await listRes.json()) as any;
    assert.equal(list.scope, 'grant_reporting');
    assert.equal(list.grants.length, 3);

    const perfRes = await fetch(`${baseUrl}/api/grants/GRANT_AA_2025/performance?month=2025-09`);
    assert.equal(perfRes.status, 200);
    const perf = (await perfRes.json()) as any;
    assert.equal(perf.records[0].reconciled, true);
    assert.equal(perf.records[0].recomputedFromPbl.attendancePct, 59.52);

    const finRes = await fetch(`${baseUrl}/api/grants/GRANT_AA_2025/finance?month=2025-09`);
    assert.equal(finRes.status, 200);
    const fin = (await finRes.json()) as any;
    assert.equal(fin.records[0].totals.weightedUtilizationPct, 80.24);
    assert.equal(fin.records[0].lines.length, 5);

    const evRes = await fetch(`${baseUrl}/api/grants/GRANT_AA_2025/evidence?month=2025-08`);
    assert.equal(evRes.status, 200);
    const ev = (await evRes.json()) as any;
    assert.equal(ev.count, 1);
    assert.equal(ev.items[0].fileName, 'student_project_activity_photo_01.png');

    // Indexed image serves 200 PNG
    const imgRes = await fetch(`${baseUrl}${ev.items[0].imageUrl}`);
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers.get('content-type'), 'image/png');

    // Path traversal blocked
    const badImgRes = await fetch(`${baseUrl}/api/evidence/files/..%2Fpackage.json`);
    assert.equal(badImgRes.status, 400);

    // Unknown file blocked (not in allow-list)
    const unindexedRes = await fetch(`${baseUrl}/api/evidence/files/not_in_index.png`);
    assert.equal(unindexedRes.status, 404);
  });

  it('GET /api/data-quality returns persisted checks and table counts', async () => {
    const res = await fetch(`${baseUrl}/api/data-quality`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as any;
    assert.equal(body.summary.tableCounts.schools, 2300);
    assert.equal(body.summary.tableCounts.monthlyResponses, 6900);
    assert.ok(body.checks.length >= 14);
  });

  it('validates invalid query parameters with 400', async () => {
    const res = await fetch(`${baseUrl}/api/dashboard/overview?month=bad-month`);
    assert.equal(res.status, 400);
  });
});
