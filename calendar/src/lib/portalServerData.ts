import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import type { Event, Notice } from '@/types';

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const SUPABASE_TIMEOUT_MS = 6000;
const WEATHER_TIMEOUT_MS = 4000;

export const PORTAL_EVENTS_REVALIDATE_SECONDS = 300; // 5分
export const PORTAL_NOTICES_REVALIDATE_SECONDS = 300; // 5分
export const PORTAL_WEATHER_REVALIDATE_SECONDS = 900; // 15分

const WEEK_DAYS = ['日', '月', '火', '水', '木', '金', '土'];

const WEATHER_MAP: Record<number, { icon: string; text: string }> = {
  0: { icon: '☀', text: '晴れ' },
  1: { icon: '☀', text: '晴れ' },
  2: { icon: '⛅', text: '曇り' },
  3: { icon: '☁', text: '曇り' },
  45: { icon: '🌫', text: '霧' },
  48: { icon: '🌫', text: '霧' },
  51: { icon: '☔', text: '小雨' },
  53: { icon: '☔', text: '小雨' },
  55: { icon: '☔', text: '小雨' },
  61: { icon: '☔', text: '雨' },
  63: { icon: '☔', text: '雨' },
  65: { icon: '☔', text: '雨' },
  71: { icon: '☃', text: '雪' },
  73: { icon: '☃', text: '雪' },
  75: { icon: '☃', text: '雪' },
  80: { icon: '⚡', text: '雷雨' },
  81: { icon: '⚡', text: '雷雨' },
  82: { icon: '⚡', text: '雷雨' },
  95: { icon: '⚡', text: '雷雨' },
  96: { icon: '⚡', text: '雷雨' },
  99: { icon: '⚡', text: '雷雨' },
};

export type PortalWeatherInfo = {
  icon: string;
  text: string;
  temp: number;
  timeStr: string;
};

export type PortalServerMetrics = {
  todayJst: string;
  region: string;
  serverDurationMs: number;
  renderedAtJst: string;
  eventsFetchedAtJst: string | null;
  eventsCacheHit: boolean;
  eventsError: boolean;
  noticesCacheHit: boolean;
  weatherCacheHit: boolean;
};

export type PortalServerData = {
  events: Event[];
  notices: Notice[];
  weather: PortalWeatherInfo | null;
  metrics: PortalServerMetrics;
};

function toJstParts(ms: number) {
  const jst = new Date(ms + JST_OFFSET_MS);
  return {
    year: jst.getUTCFullYear(),
    month: String(jst.getUTCMonth() + 1).padStart(2, '0'),
    day: String(jst.getUTCDate()).padStart(2, '0'),
    hours: String(jst.getUTCHours()).padStart(2, '0'),
    minutes: String(jst.getUTCMinutes()).padStart(2, '0'),
    seconds: String(jst.getUTCSeconds()).padStart(2, '0'),
  };
}

export function getJstTodayStrServer(nowMs: number = Date.now()): string {
  const p = toJstParts(nowMs);
  return `${p.year}-${p.month}-${p.day}`;
}

export function formatJstTimeHMS(nowMs: number): string {
  const p = toJstParts(nowMs);
  return `${p.hours}:${p.minutes}:${p.seconds}`;
}

export function formatJstTimeHM(nowMs: number): string {
  const p = toJstParts(nowMs);
  return `${p.hours}:${p.minutes}`;
}

export function formatDateJaServer(dateStr: string): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  const week = WEEK_DAYS[utcDate.getUTCDay()];
  return `${y}年${m}月${d}日（${week}）`;
}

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

async function fetchEventsForDateOrigin(todayJst: string): Promise<{
  events: Event[];
  fetchedAtMs: number;
}> {
  const supabase = createServerAnonSupabase();
  const { data, error } = await supabase
    .from('events')
    .select('*')
    .eq('date', todayJst)
    .order('time', { ascending: true });

  if (error || !Array.isArray(data)) {
    throw new Error('Failed to fetch events');
  }

  return {
    events: data as Event[],
    fetchedAtMs: Date.now(),
  };
}

async function fetchNoticesForDateOrigin(todayJst: string): Promise<{
  notices: Notice[];
  fetchedAtMs: number;
}> {
  const supabase = createServerAnonSupabase();
  const { data, error } = await supabase
    .from('notices')
    .select('*')
    .eq('is_active', true)
    .lte('start_at', todayJst)
    .gte('end_at', todayJst)
    .order('created_at', { ascending: false });

  if (error || !Array.isArray(data)) {
    throw new Error('Failed to fetch notices');
  }

  return {
    notices: data as Notice[],
    fetchedAtMs: Date.now(),
  };
}

async function fetchWeatherOrigin(): Promise<{
  weather: PortalWeatherInfo;
  fetchedAtMs: number;
}> {
  const response = await fetch(
    'https://api.open-meteo.com/v1/forecast?latitude=33.59&longitude=130.40&current=temperature_2m,weather_code&timezone=Asia/Tokyo',
    {
      cache: 'no-store',
      signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS),
    }
  );
  if (!response.ok) {
    throw new Error('Weather API error');
  }

  const data = (await response.json()) as {
    current?: { temperature_2m?: number; weather_code?: number };
  };
  if (
    typeof data.current?.temperature_2m !== 'number' ||
    typeof data.current?.weather_code !== 'number'
  ) {
    throw new Error('Invalid weather response');
  }

  const fetchedAtMs = Date.now();
  const mapped = WEATHER_MAP[data.current.weather_code] || {
    icon: '☁',
    text: '曇り',
  };

  return {
    weather: {
      icon: mapped.icon,
      text: mapped.text,
      temp: Math.round(data.current.temperature_2m),
      timeStr: formatJstTimeHM(fetchedAtMs),
    },
    fetchedAtMs,
  };
}

/**
 * 日付キー（todayJst）ごとに独立キャッシュするため、
 * JST 00:00 を跨いだ瞬間に自動的に新日付キャッシュへ切り替わり、前日のイベントを返さない。
 */
function getCachedTodayEvents(todayJst: string) {
  return unstable_cache(
    () => fetchEventsForDateOrigin(todayJst),
    ['portal-v-events', todayJst],
    {
      revalidate: PORTAL_EVENTS_REVALIDATE_SECONDS,
      tags: ['portal-v-events', `portal-v-events-${todayJst}`],
    }
  )();
}

function getCachedTodayNotices(todayJst: string) {
  return unstable_cache(
    () => fetchNoticesForDateOrigin(todayJst),
    ['portal-v-notices', todayJst],
    {
      revalidate: PORTAL_NOTICES_REVALIDATE_SECONDS,
      tags: ['portal-v-notices', `portal-v-notices-${todayJst}`],
    }
  )();
}

const getCachedFukuokaWeather = unstable_cache(
  () => fetchWeatherOrigin(),
  ['portal-v-weather'],
  {
    revalidate: PORTAL_WEATHER_REVALIDATE_SECONDS,
    tags: ['portal-v-weather'],
  }
);

export async function getPortalServerData(): Promise<PortalServerData> {
  const startedPerf = performance.now();
  const requestStartMs = Date.now();
  const todayJst = getJstTodayStrServer(requestStartMs);

  const [eventsResult, noticesResult, weatherResult] = await Promise.allSettled([
    getCachedTodayEvents(todayJst),
    getCachedTodayNotices(todayJst),
    getCachedFukuokaWeather(),
  ]);

  const serverDurationMs = Math.max(
    0,
    Math.round((performance.now() - startedPerf) * 10) / 10
  );
  const renderedAtJst = formatJstTimeHMS(Date.now());

  const eventsOk = eventsResult.status === 'fulfilled';
  const noticesOk = noticesResult.status === 'fulfilled';
  const weatherOk = weatherResult.status === 'fulfilled';

  const events = eventsOk ? eventsResult.value.events : [];
  const notices = noticesOk ? noticesResult.value.notices : [];
  const weather = weatherOk ? weatherResult.value.weather : null;

  const eventsFetchedAtMs = eventsOk ? eventsResult.value.fetchedAtMs : null;
  const noticesFetchedAtMs = noticesOk ? noticesResult.value.fetchedAtMs : null;
  const weatherFetchedAtMs = weatherOk ? weatherResult.value.fetchedAtMs : null;

  return {
    events,
    notices,
    weather,
    metrics: {
      todayJst,
      region: process.env.VERCEL_REGION || 'local',
      serverDurationMs,
      renderedAtJst,
      eventsFetchedAtJst:
        eventsFetchedAtMs !== null ? formatJstTimeHMS(eventsFetchedAtMs) : null,
      eventsCacheHit:
        eventsFetchedAtMs !== null && eventsFetchedAtMs < requestStartMs,
      eventsError: !eventsOk,
      noticesCacheHit:
        noticesFetchedAtMs !== null && noticesFetchedAtMs < requestStartMs,
      weatherCacheHit:
        weatherFetchedAtMs !== null && weatherFetchedAtMs < requestStartMs,
    },
  };
}
