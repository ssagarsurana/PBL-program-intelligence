import type {
  GradeFilter,
  SessionSubject,
  SubjectTaughtFilter,
} from '../../../shared/types.js';

/**
 * Returns SQL column expressions for enrollment and attendance respecting:
 * - grade ('all' | '6' | '7' | '8')
 * - sessionSubject ('all' -> 2 sessions/grade, 'science' -> 1, 'math' -> 1)
 *
 * NOTE: Survey column filter `subjectTaught` ("Which subject do you teach?")
 * is applied in the WHERE clause and does NOT alter the 2x denominator!
 */
export function buildMetricExpressions(
  grade: GradeFilter,
  sessionSubject: SessionSubject,
  alias = 'mr'
): { enrollmentExpr: string; attendanceExpr: string } {
  const enrCols =
    grade === '6'
      ? [`${alias}.enr_6`]
      : grade === '7'
        ? [`${alias}.enr_7`]
        : grade === '8'
          ? [`${alias}.enr_8`]
          : [`${alias}.enr_6`, `${alias}.enr_7`, `${alias}.enr_8`];

  const grades: Array<'6' | '7' | '8'> = grade === 'all' ? ['6', '7', '8'] : [grade];
  const attCols: string[] = [];
  for (const g of grades) {
    if (sessionSubject === 'all' || sessionSubject === 'science') {
      attCols.push(`${alias}.att_${g}_sci`);
    }
    if (sessionSubject === 'all' || sessionSubject === 'math') {
      attCols.push(`${alias}.att_${g}_math`);
    }
  }

  return {
    enrollmentExpr: `(${enrCols.join(' + ')})`,
    attendanceExpr: `(${attCols.join(' + ')})`,
  };
}

export function buildWhereClause(options: {
  month?: string;
  district?: string;
  block?: string;
  subjectTaught?: SubjectTaughtFilter;
  mrAlias?: string;
  schoolAlias?: string;
}): { whereSql: string; params: Array<string | number> } {
  const mr = options.mrAlias ?? 'mr';
  const s = options.schoolAlias ?? 's';
  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (options.month) {
    clauses.push(`${mr}.reporting_month = ?`);
    params.push(options.month);
  }
  if (options.district) {
    clauses.push(`${s}.district = ?`);
    params.push(options.district);
  }
  if (options.block) {
    clauses.push(`${s}.block = ?`);
    params.push(options.block);
  }
  if (options.subjectTaught && options.subjectTaught !== 'all') {
    clauses.push(`${mr}.subject_taught = ?`);
    params.push(options.subjectTaught);
  }

  return {
    whereSql: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '',
    params,
  };
}
