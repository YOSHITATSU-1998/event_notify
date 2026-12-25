import { createClient } from '@supabase/supabase-js';
import type { Event, Notice } from '@/types';

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const SUPABASE_TIMEOUT_MS = 6000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const WEEK_DAYS = ['日', '月', '火', '水', '木', '金', '土'];

export const PUBLIC_ISR_REVALIDATE_SECONDS = 300; // 5分

/**
 * 公開画面（ポータル・カレンダー）の参照元テーブル名。
 * Ver.4.15 Stage A（シャドー運用中）のため現在は 'events' を維持。
 * Stage B 本番切替時にここを 'events_view' へ変更する。
 */
export const PUBLIC_EVENTS_TABLE = 'events';

export const CACHE_TAG_PUBLIC_EVENTS = 'public-events';
export const CACHE_TAG_PORTAL_EVENTS = 'portal-events';
export const CACHE_TAG_CALENDAR_EVENTS = 'calendar-events';
export const CACHE_TAG_PORTAL_NOTICES = 'portal-notices';

export function getJstTodayDateStr(nowMs: number = Date.now()): string {
  const jst = new Date(nowMs + JST_OFFSET_MS);
  const year = jst.getUTCFullYear();
  const month = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(jst.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  const year = utc.getUTCFullYear();
  const month = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const day = String(utc.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidDateStr(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() + 1 === m &&
    dt.getUTCDate() === d
  );
}

export function formatDateJa(dateStr: string): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${y}年${m}月${d}日（${WEEK_DAYS[dt.getUTCDay()]}）`;
}

function createTaggedAnonSupabase(tags: string[]) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return null;
  }

  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          next: {
            revalidate: PUBLIC_ISR_REVALIDATE_SECONDS,
            tags,
          },
          signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
        }),
    },
  });
}

export async function fetchPortalDayIsrData(targetDate: string): Promise<{
  events: Event[];
  notices: Notice[];
  eventsError: boolean;
}> {
  const eventsClient = createTaggedAnonSupabase([
    CACHE_TAG_PUBLIC_EVENTS,
    CACHE_TAG_PORTAL_EVENTS,
  ]);
  const noticesClient = createTaggedAnonSupabase([CACHE_TAG_PORTAL_NOTICES]);

  if (!eventsClient || !noticesClient) {
    return { events: [], notices: [], eventsError: true };
  }

  const [eventsRes, noticesRes] = await Promise.allSettled([
    eventsClient
      .from(PUBLIC_EVENTS_TABLE)
      .select('*')
      .eq('date', targetDate)
      .order('time', { ascending: true }),
    noticesClient
      .from('notices')
      .select('*')
      .eq('is_active', true)
      .lte('start_at', targetDate)
      .gte('end_at', targetDate)
      .order('created_at', { ascending: false }),
  ]);

  let events: Event[] = [];
  let eventsError = false;
  if (
    eventsRes.status === 'fulfilled' &&
    !eventsRes.value.error &&
    Array.isArray(eventsRes.value.data)
  ) {
    events = eventsRes.value.data as Event[];
  } else {
    eventsError = true;
  }

  let notices: Notice[] = [];
  if (
    noticesRes.status === 'fulfilled' &&
    !noticesRes.value.error &&
    Array.isArray(noticesRes.value.data)
  ) {
    notices = noticesRes.value.data as Notice[];
  }

  return { events, notices, eventsError };
}

export async function fetchCalendarMonthIsrData(
  year: number,
  monthIndex0: number
): Promise<{
  events: Event[];
  fetchError: boolean;
}> {
  const client = createTaggedAnonSupabase([
    CACHE_TAG_PUBLIC_EVENTS,
    CACHE_TAG_CALENDAR_EVENTS,
  ]);
  if (!client) {
    return { events: [], fetchError: true };
  }

  const month1 = monthIndex0 + 1;
  const monthStr = String(month1).padStart(2, '0');
  const lastDayNum = new Date(Date.UTC(year, month1, 0)).getUTCDate();
  const firstDay = `${year}-${monthStr}-01`;
  const lastDate = `${year}-${monthStr}-${String(lastDayNum).padStart(2, '0')}`;

  try {
    const { data, error } = await client
      .from(PUBLIC_EVENTS_TABLE)
      .select('*')
      .gte('date', firstDay)
      .lte('date', lastDate)
      .order('time', { ascending: true });

    if (error || !Array.isArray(data)) {
      return { events: [], fetchError: true };
    }

    return { events: data as Event[], fetchError: false };
  } catch {
    return { events: [], fetchError: true };
  }
}
