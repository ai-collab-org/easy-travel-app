export type RangeCheck =
  | { ok: true }
  | { ok: false; message: string; field?: "start" | "end" };

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function isISODate(value: string): boolean {
  if (!ISO.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function todayISO(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function addMonthsClamped(iso: string, months: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d.toISOString().slice(0, 10);
}

export function horizonEnd(today: string): string {
  return `${Number(today.slice(0, 4)) + 2}-12-31`;
}

export function validateRange(
  start: string,
  end: string,
  today: string,
): RangeCheck {
  if (!isISODate(start)) {
    return { ok: false, field: "start", message: "Choose a valid start date." };
  }
  if (!isISODate(end)) {
    return { ok: false, field: "end", message: "Choose a valid end date." };
  }
  // One day of slack absorbs the traveller's timezone being ahead of UTC.
  const earliest = addDays(today, -1);
  if (start < earliest) {
    return {
      ok: false,
      field: "start",
      message: "The start date cannot be in the past.",
    };
  }
  if (end < start) {
    return {
      ok: false,
      field: "end",
      message: "The end date is before the start date.",
    };
  }
  if (end > addMonthsClamped(start, 1)) {
    return {
      ok: false,
      field: "end",
      message: "A trip can be at most one calendar month.",
    };
  }
  if (end > horizonEnd(today)) {
    return {
      ok: false,
      field: "end",
      message: "The end date is too far ahead.",
    };
  }
  return { ok: true };
}

export function eachDate(start: string, end: string): string[] {
  const out: string[] = [];
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < 400) {
    out.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return out;
}
