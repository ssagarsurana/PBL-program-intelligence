export function fmtPct(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'N/A';
  return `${value.toFixed(decimals)}%`;
}

export function fmtNum(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'N/A';
  return new Intl.NumberFormat('en-IN').format(value);
}

export function fmtPp(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'N/A';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)} pp`;
}

export function fmtMonth(month: string): string {
  switch (month) {
    case '2025-07':
      return 'July 2025';
    case '2025-08':
      return 'August 2025';
    case '2025-09':
      return 'September 2025';
    default:
      return month;
  }
}

export function fmtMonthShort(month: string): string {
  switch (month) {
    case '2025-07':
      return 'Jul 2025';
    case '2025-08':
      return 'Aug 2025';
    case '2025-09':
      return 'Sep 2025';
    default:
      return month;
  }
}

export function fmtFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function fmtDateTime(iso: string | null): string {
  if (!iso) return 'N/A';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}
