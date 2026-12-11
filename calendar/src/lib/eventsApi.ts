import { createClient } from '@supabase/supabase-js';

export type PublicEventItem = {
  date: string;
  venue: string;
  title: string;
  time: string | null;
};

export type RawEventRow = {
  date: string | null;
  venue: string | null;
  title: string | null;
  time: string | null;
  event_type: string | null;
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_FETCH_TIMEOUT_MS = 8000;

/**
 * dateクエリ値の厳密バリデーション。
 * 欠落・重複・書式違反・実在しない日付（例: 2026-02-30）を拒否する。
 */
export function validateDateParam(dateValues: string[]): string | null {
  if (dateValues.length !== 1) {
    return null;
  }

  const target = dateValues[0];
  if (!DATE_PATTERN.test(target)) {
    return null;
  }

  const [yearStr, monthStr, dayStr] = target.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() + 1 !== month ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }

  return target;
}

/**
 * 時刻文字列を日本時間の HH:MM 形式へ正規化する。
 * 未定・空欄は null を返す。
 */
export function normalizeEventTime(timeValue: unknown): string | null {
  if (timeValue === null || timeValue === undefined) {
    return null;
  }

  const raw = String(timeValue).trim();
  if (
    !raw ||
    raw === '（時刻未定）' ||
    raw.toLowerCase() === 'none' ||
    raw.toLowerCase() === 'null'
  ) {
    return null;
  }

  const hmMatch = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (hmMatch) {
    const hours = hmMatch[1].padStart(2, '0');
    const minutes = hmMatch[2];
    return `${hours}:${minutes}`;
  }

  if (raw.length >= 5 && raw.slice(0, 5).includes(':')) {
    return raw.slice(0, 5);
  }

  return raw;
}

/**
 * 手動登録イベントかどうかを判定する。
 */
export function isManualEvent(eventType: unknown): boolean {
  return typeof eventType === 'string' && eventType.trim().toLowerCase() === 'manual';
}

/**
 * 現在時刻を JST (+09:00) の秒精度 ISO 8601 文字列で生成する。
 */
export function formatJstIsoNow(now: Date = new Date()): string {
  const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const year = jst.getUTCFullYear();
  const month = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(jst.getUTCDate()).padStart(2, '0');
  const hours = String(jst.getUTCHours()).padStart(2, '0');
  const minutes = String(jst.getUTCMinutes()).padStart(2, '0');
  const seconds = String(jst.getUTCSeconds()).padStart(2, '0');

  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}+09:00`;
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * 手動登録イベントを除外し、返却用4項目への整形とソートを行う。
 * 時刻昇順（未定は末尾）、同刻時は venue -> title の順。
 * 同名の昼夜公演は重複排除せずそのまま保持する。
 */
export function transformAndSortEvents(
  rows: RawEventRow[],
  targetDate: string
): PublicEventItem[] {
  return rows
    .filter((row) => !isManualEvent(row.event_type))
    .map((row) => ({
      date: row.date ? String(row.date) : targetDate,
      venue: row.venue ? String(row.venue) : '',
      title: row.title ? String(row.title) : '',
      time: normalizeEventTime(row.time),
    }))
    .sort((a, b) => {
      const timeA = a.time ?? '99:99';
      const timeB = b.time ?? '99:99';
      const timeDiff = compareStrings(timeA, timeB);
      if (timeDiff !== 0) return timeDiff;

      const venueDiff = compareStrings(a.venue, b.venue);
      if (venueDiff !== 0) return venueDiff;

      return compareStrings(a.title, b.title);
    });
}

function createNoStoreFetch(timeoutMs: number): typeof fetch {
  return (input, init) => {
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal
      ? AbortSignal.any([init.signal, timeoutSignal])
      : timeoutSignal;

    return fetch(input, {
      ...init,
      cache: 'no-store',
      signal,
    });
  };
}

/**
 * 指定日の自動取得イベントをSupabaseから取得する。
 * 公開カレンダーと同一の anon key 権限を利用する。
 */
export async function fetchPublicEventsByDate(
  targetDate: string,
  timeoutMs: number = DEFAULT_FETCH_TIMEOUT_MS
): Promise<PublicEventItem[]> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Supabase configuration is missing');
  }

  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      fetch: createNoStoreFetch(timeoutMs),
    },
  });

  const { data, error } = await client
    .from('events')
    .select('date, venue, title, time, event_type')
    .eq('date', targetDate)
    .order('time', { ascending: true, nullsFirst: false });

  if (error || !Array.isArray(data)) {
    throw new Error('Failed to query events from Supabase');
  }

  return transformAndSortEvents(data as RawEventRow[], targetDate);
}
