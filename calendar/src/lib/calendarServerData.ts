import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import type { Event } from '@/types';
import {
  formatJstTimeHMS,
  getJstTodayStrServer,
} from './portalServerData';

const SUPABASE_TIMEOUT_MS = 6000;
export const CALENDAR_MONTH_REVALIDATE_SECONDS = 300; // 5分

export type CalendarServerMetrics = {
  todayJst: string;
  yearMonth: string;
  region: string;
  serverDurationMs: number;
  renderedAtJst: string;
  fetchedAtJst: string | null;
  cacheHit: boolean;
  fetchError: boolean;
  monthEventCount: number;
};

export type CalendarInitialServerData = {
  initialYear: number;
  initialMonth: number; // 0-11
  todayJst: string;
  monthEvents: Event[];
  metrics: CalendarServerMetrics;
};

function createServerAnonSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error('Supabase env missing');
  }

  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      fetch: (input, init) => {
        const timeoutSignal = AbortSignal.timeout(SUPABASE_TIMEOUT_MS);
        const signal = init?.signal
          ? AbortSignal.any([init.signal, timeoutSignal])
          : timeoutSignal;
        return fetch(input, { ...init, cache: 'no-store', signal });
      },
    },
  });
}

function getMonthDateBounds(year: number, monthIndex0: number): {
  firstDay: string;
  lastDate: string;
} {
  const month1 = monthIndex0 + 1;
  const monthStr = String(month1).padStart(2, '0');
  const lastDayNum = new Date(Date.UTC(year, month1, 0)).getUTCDate();
  return {
    firstDay: `${year}-${monthStr}-01`,
    lastDate: `${year}-${monthStr}-${String(lastDayNum).padStart(2, '0')}`,
  };
}

async function fetchMonthEventsOrigin(
  year: number,
  monthIndex0: number
): Promise<{ events: Event[]; fetchedAtMs: number }> {
  const { firstDay, lastDate } = getMonthDateBounds(year, monthIndex0);
  const supabase = createServerAnonSupabase();

  const { data, error } = await supabase
    .from('events')
    .select('*')
    .gte('date', firstDay)
    .lte('date', lastDate)
    .order('time', { ascending: true });

  if (error || !Array.isArray(data)) {
    throw new Error('Failed to fetch monthly events');
  }

  return {
    events: data as Event[],
    fetchedAtMs: Date.now(),
  };
}

function getCachedMonthEvents(
  year: number,
  monthIndex0: number,
  yearMonth: string
) {
  return unstable_cache(
    () => fetchMonthEventsOrigin(year, monthIndex0),
    ['calendar-v-month', yearMonth],
    {
      revalidate: CALENDAR_MONTH_REVALIDATE_SECONDS,
      tags: ['calendar-v-month', `calendar-v-month-${yearMonth}`],
    }
  )();
}

export async function getCalendarInitialServerData(): Promise<CalendarInitialServerData> {
  const startedPerf = performance.now();
  const requestStartMs = Date.now();
  const todayJst = getJstTodayStrServer(requestStartMs);

  const [yStr, mStr] = todayJst.split('-');
  const initialYear = Number(yStr);
  const initialMonth = Number(mStr) - 1; // 0-11
  const yearMonth = `${yStr}-${mStr}`;

  let monthEvents: Event[] = [];
  let fetchedAtMs: number | null = null;
  let fetchError = false;

  try {
    const result = await getCachedMonthEvents(
      initialYear,
      initialMonth,
      yearMonth
    );
    monthEvents = result.events;
    fetchedAtMs = result.fetchedAtMs;
  } catch {
    fetchError = true;
  }

  const serverDurationMs = Math.max(
    0,
    Math.round((performance.now() - startedPerf) * 10) / 10
  );

  return {
    initialYear,
    initialMonth,
    todayJst,
    monthEvents,
    metrics: {
      todayJst,
      yearMonth,
      region: process.env.VERCEL_REGION || 'local',
      serverDurationMs,
      renderedAtJst: formatJstTimeHMS(Date.now()),
      fetchedAtJst:
        fetchedAtMs !== null ? formatJstTimeHMS(fetchedAtMs) : null,
      cacheHit: fetchedAtMs !== null && fetchedAtMs < requestStartMs,
      fetchError,
      monthEventCount: monthEvents.length,
    },
  };
}
