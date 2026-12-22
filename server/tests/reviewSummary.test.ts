import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import { openDatabase, type SqliteDb } from '../src/db/client.js';
import { runSeed } from '../src/db/seed.js';
import { createApp } from '../src/app.js';
import { getDashboardOverview } from '../src/services/analyticsService.js';
import { getMonthlyReviewSummary, REVIEW_MIN_SCHOOLS } from '../src/services/reviewService.js';
import type { DashboardFilters, MonthlyReviewSummaryResponse } from '../../shared/types.js';

const base: Omit<DashboardFilters, 'month'> = {
  grade: 'all',
  subjectTaught: 'all',
  sessionSubject: 'all',
};

describe('Monthly Review Summary (deterministic, no AI)', () => {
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
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
    db.close();
  });

  it('uses the same numbers as the dashboard overview', () => {
    const filters = { ...base, month: '2025-09' };
    const ov = getDashboardOverview(db, filters);
    const s = getMonthlyReviewSummary(db, filters);
    assert.equal(s.generatedBy, 'deterministic_rules');
    assert.equal(s.overallRiskStatus, ov.kpis.overallRiskStatus);
    assert.match(s.headline.text, new RegExp(`${ov.kpis.attendanceRate.valuePct!.toFixed(1)}%`));
    assert.match(s.headline.text, new RegExp(`${ov.kpis.participationRate.valuePct!.toFixed(1)}%`));
  });

  it('every summary line carries at least one source fact', () => {
    const s = getMonthlyReviewSummary(db, { ...base, month: '2025-09' });
    const all = [s.headline, ...s.achievements, ...s.changes, ...s.risks, ...s.discussionPoints];
    assert.ok(all.length >= 5);
    for (const item of all) {
      assert.ok(item.text.length > 0);
      assert.ok(item.facts.length > 0, `missing facts for: ${item.text}`);
    }
  });

  it('July has no previous month, so it says so instead of inventing a change', () => {
    const s = getMonthlyReviewSummary(db, { ...base, month: '2025-07' });
    assert.equal(s.previousMonth, null);
    assert.equal(s.changes.length, 1);
    assert.match(s.changes[0].text, /first month/);
  });

  it('priority districts are below On Track, sorted worst first, and meet the minimum school count', () => {
    const s = getMonthlyReviewSummary(db, { ...base, month: '2025-09' });
    assert.equal(s.priorityLevel, 'district');
    assert.ok(s.priorityGeographies.length > 0 && s.priorityGeographies.length <= 5);
    for (let i = 0; i < s.priorityGeographies.length; i += 1) {
      const g = s.priorityGeographies[i];
      assert.notEqual(g.riskStatus, 'On Track');
      assert.ok(g.schoolCount >= REVIEW_MIN_SCHOOLS.district);
      if (i > 0) assert.ok((g.attendancePct ?? 0) >= (s.priorityGeographies[i - 1].attendancePct ?? 0));
    }
  });

  it('switches to blocks inside a selected district, and to no list for a single block', () => {
    const anyDistrict = getMonthlyReviewSummary(db, { ...base, month: '2025-09' }).priorityGeographies[0].district;
    const d = getMonthlyReviewSummary(db, { ...base, month: '2025-09', district: anyDistrict });
    assert.equal(d.priorityLevel, 'block');
    for (const g of d.priorityGeographies) assert.equal(g.district, anyDistrict);

    const blockRow = db
      .prepare('SELECT block FROM schools WHERE district = ? LIMIT 1')
      .get(anyDistrict) as { block: string };
    const b = getMonthlyReviewSummary(db, { ...base, month: '2025-09', district: anyDistrict, block: blockRow.block });
    assert.equal(b.priorityLevel, null);
    assert.equal(b.priorityGeographies.length, 0);
  });

  it('GET /api/review/summary returns the summary with copy-ready Markdown', async () => {
    const res = await fetch(`${baseUrl}/api/review/summary?month=2025-09`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as MonthlyReviewSummaryResponse;
    assert.equal(body.month, '2025-09');
    assert.match(body.markdown, /# Monthly PBL Program Review: September 2025/);
    assert.match(body.markdown, /## Discussion points for the review meeting/);
  });

  it('GET /api/review/summary rejects a malformed month', async () => {
    const res = await fetch(`${baseUrl}/api/review/summary?month=September`);
    assert.equal(res.status, 400);
  });
});
