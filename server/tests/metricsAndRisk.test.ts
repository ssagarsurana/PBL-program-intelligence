import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAttendanceDenominator,
  calculateAttendancePct,
  calculateBudgetPacing,
  calculateCountMoM,
  calculateEvidenceOfParticipatingPct,
  calculateEvidencePct,
  calculateParticipationPct,
  calculateRateMoM,
  calculateWeightedUtilizationPct,
  getPreviousMonth,
} from '../../shared/metrics.js';
import {
  classifyRiskPct,
  classifyRiskRatio,
  gapToOnTrackPp,
} from '../../shared/riskRules.js';

describe('Attendance calculations (2x combined vs 1x single session)', () => {
  it('uses 2x denominator for combined Science & Math sessions', () => {
    assert.equal(calculateAttendanceDenominator(100, 'all'), 200);
    assert.equal(calculateAttendancePct(120, 100, 'all'), 60);
    // Matches verified September 2025 overall figure: 487,336 / (2 * 402,142) = 60.59%
    assert.equal(calculateAttendancePct(487336, 402142, 'all'), 60.59);
  });

  it('uses 1x denominator for Science-only or Math-only session slices', () => {
    assert.equal(calculateAttendanceDenominator(100, 'science'), 100);
    assert.equal(calculateAttendanceDenominator(100, 'math'), 100);
    // Class 6 Sep Science: 83,629 / 142,699 = 58.61%
    assert.equal(calculateAttendancePct(83629, 142699, 'science'), 58.61);
    // Class 6 Sep Math: 82,067 / 142,699 = 57.51%
    assert.equal(calculateAttendancePct(82067, 142699, 'math'), 57.51);
  });

  it('handles zero enrollment safely without NaN or Infinity', () => {
    assert.equal(calculateAttendanceDenominator(0, 'all'), 0);
    assert.equal(calculateAttendancePct(0, 0, 'all'), null);
    assert.equal(calculateAttendancePct(0, 0, 'science'), null);
    assert.equal(calculateAttendancePct(50, 0, 'math'), null);
    assert.equal(classifyRiskRatio(0, 0), null);
  });
});

describe('Participation and evidence submission percentages', () => {
  it('computes participation % against total schools', () => {
    assert.equal(calculateParticipationPct(1687, 2300), 73.35);
    assert.equal(calculateParticipationPct(1899, 2300), 82.57);
    assert.equal(calculateParticipationPct(2119, 2300), 92.13);
    assert.equal(calculateParticipationPct(0, 0), null);
  });

  it('uses total schools as primary evidence denominator and participating as secondary', () => {
    // September 2025: 1734 / 2300 = 75.39% (all schools), 1734 / 2119 = 81.83% (participating)
    assert.equal(calculateEvidencePct(1734, 2300), 75.39);
    assert.equal(calculateEvidenceOfParticipatingPct(1734, 2119), 81.83);
    assert.equal(calculateEvidencePct(0, 0), null);
    assert.equal(calculateEvidenceOfParticipatingPct(0, 0), null);
  });
});

describe('Exact 75 / 60 / 35 risk threshold boundaries', () => {
  it('classifies exact percentage boundaries properly', () => {
    assert.equal(classifyRiskPct(100), 'On Track');
    assert.equal(classifyRiskPct(75), 'On Track');
    assert.equal(classifyRiskPct(74.99), 'Behind');
    assert.equal(classifyRiskPct(60), 'Behind');
    assert.equal(classifyRiskPct(59.99), 'At Risk');
    assert.equal(classifyRiskPct(35), 'At Risk');
    assert.equal(classifyRiskPct(34.99), 'Critical');
    assert.equal(classifyRiskPct(0), 'Critical');
    assert.equal(classifyRiskPct(null), null);
  });

  it('classifies exact rational ratios without floating-point drift', () => {
    assert.equal(classifyRiskRatio(75, 100), 'On Track');
    assert.equal(classifyRiskRatio(7499, 10000), 'Behind');
    assert.equal(classifyRiskRatio(60, 100), 'Behind');
    assert.equal(classifyRiskRatio(5999, 10000), 'At Risk');
    assert.equal(classifyRiskRatio(35, 100), 'At Risk');
    assert.equal(classifyRiskRatio(3499, 10000), 'Critical');
    // Verified real CSV boundary rows
    assert.equal(classifyRiskRatio(600, 1000), 'Behind');
    assert.equal(classifyRiskRatio(150, 200), 'On Track');
  });

  it('computes gap to On Track (75%) cleanly', () => {
    assert.equal(gapToOnTrackPp(80), 0);
    assert.equal(gapToOnTrackPp(75), 0);
    assert.equal(gapToOnTrackPp(60.59), 14.41);
    assert.equal(gapToOnTrackPp(null), null);
  });
});

describe('Month-over-month (MoM) calculations', () => {
  it('returns null previous month for July 2025', () => {
    assert.equal(getPreviousMonth('2025-07'), null);
    assert.equal(getPreviousMonth('2025-08'), '2025-07');
    assert.equal(getPreviousMonth('2025-09'), '2025-08');
  });

  it('calculates rate deltas in percentage points', () => {
    assert.deepEqual(calculateRateMoM(73.35, null), {
      previousPct: null,
      deltaPp: null,
      direction: null,
    });
    assert.deepEqual(calculateRateMoM(82.57, 73.35), {
      previousPct: 73.35,
      deltaPp: 9.22,
      direction: 'up',
    });
    assert.deepEqual(calculateRateMoM(50, 55.5), {
      previousPct: 55.5,
      deltaPp: -5.5,
      direction: 'down',
    });
    assert.deepEqual(calculateRateMoM(60, 60), {
      previousPct: 60,
      deltaPp: 0,
      direction: 'flat',
    });
  });

  it('handles zero previous count safely in relative MoM %', () => {
    assert.deepEqual(calculateCountMoM(10, 0), {
      previous: 0,
      delta: 10,
      relativePct: null,
      direction: 'up',
    });
    assert.deepEqual(calculateCountMoM(1899, 1687), {
      previous: 1687,
      delta: 212,
      relativePct: 12.57,
      direction: 'up',
    });
  });
});

describe('Grant weighted utilization and linear pacing benchmarks', () => {
  it('calculates weighted utilization across total units', () => {
    assert.equal(calculateWeightedUtilizationPct(341, 425), 80.24);
    assert.equal(calculateWeightedUtilizationPct(291, 359), 81.06);
    assert.equal(calculateWeightedUtilizationPct(251, 316), 79.43);
    assert.equal(calculateWeightedUtilizationPct(10, 0), null);
  });

  it('paces Month 1 spend (~31%) as On pace rather than Critical', () => {
    const m1 = calculateBudgetPacing(1, 3, 30.59);
    assert.equal(m1.expectedBenchmarkPct, 33.33);
    assert.equal(m1.variancePp, -2.74);
    assert.equal(m1.pacingStatus, 'On pace');

    const m3 = calculateBudgetPacing(3, 3, 80.24);
    assert.equal(m3.expectedBenchmarkPct, 100);
    assert.equal(m3.pacingStatus, 'Slightly behind pace');
  });
});
