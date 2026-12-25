const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

function toJstParts(date: Date) {
  const jst = new Date(date.getTime() + JST_OFFSET_MS);
  return {
    year: jst.getUTCFullYear(),
    month: String(jst.getUTCMonth() + 1).padStart(2, '0'),
    day: String(jst.getUTCDate()).padStart(2, '0'),
    hours: String(jst.getUTCHours()).padStart(2, '0'),
    minutes: String(jst.getUTCMinutes()).padStart(2, '0'),
    seconds: String(jst.getUTCSeconds()).padStart(2, '0'),
  };
}

export function getJstTodayDateStr(nowMs: number = Date.now()): string {
  const p = toJstParts(new Date(nowMs));
  return `${p.year}-${p.month}-${p.day}`;
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  const year = utc.getUTCFullYear();
  const month = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const day = String(utc.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * 指定時刻（nowMs）が属する JST 1日（00:00:00 JST 〜 翌00:00:00 JST）の
 * UTC ISO 範囲 [startUtcIso, endUtcIso) を返す。
 */
export function getJstDayBoundsUtcIso(nowMs: number = Date.now()): {
  startUtcIso: string;
  endUtcIso: string;
} {
  const todayJst = getJstTodayDateStr(nowMs);
  const tomorrowJst = addDaysToDateStr(todayJst, 1);

  const startMs = Date.parse(`${todayJst}T00:00:00+09:00`);
  const endMs = Date.parse(`${tomorrowJst}T00:00:00+09:00`);

  return {
    startUtcIso: new Date(startMs).toISOString(),
    endUtcIso: new Date(endMs).toISOString(),
  };
}

export function formatJstIso(input: Date | string): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid date value');
  }
  const p = toJstParts(date);
  return `${p.year}-${p.month}-${p.day}T${p.hours}:${p.minutes}:${p.seconds}+09:00`;
}

export function formatJstDisplay(input: Date | string | null | undefined): string | null {
  if (!input) {
    return null;
  }
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const p = toJstParts(date);
  return `${p.year}/${p.month}/${p.day} ${p.hours}:${p.minutes}:${p.seconds} JST`;
}

/**
 * DB上の TIME 文字列（例: "10:00:00", "10:00"）を "HH:MM" に正規化する。
 * NULL / 空文字 / 未定表記は null を返す。
 */
export function normalizeDbTime(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const raw = String(value).trim();
  if (
    !raw ||
    raw === '（時刻未定）' ||
    raw.toLowerCase() === 'null' ||
    raw.toLowerCase() === 'none'
  ) {
    return null;
  }
  const match = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) {
    return raw;
  }
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}
