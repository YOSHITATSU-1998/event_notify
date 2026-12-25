import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import type { Event, Notice } from '@/types';
import EventSection from '@/components/EventSection';
import VenueList from '@/components/VenueList';
import FeedbackBox from '@/components/FeedbackBox';
import AppFooter from '@/components/AppFooter';
import {
  formatDateJaServer,
  formatJstTimeHMS,
  getJstTodayStrServer,
} from '@/lib/portalServerData';
import { PortalIsrPerfPanel } from '../../PortalIsrPerfPanel';
import { PortalWeatherClient } from '../../PortalWeatherClient';

// 純粋な ISR（5分ごとにページHTML丸ごと再生成・2人目以降はCDNから直接配信）
export const revalidate = 300;
export const dynamicParams = true;

export function generateStaticParams() {
  return [{ date: getJstTodayStrServer() }];
}

export const metadata: Metadata = {
  title: '福岡イベント情報（Ver.4.16 ISR実験版）',
  robots: {
    index: false,
    follow: false,
  },
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateStr(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() + 1 === m &&
    dt.getUTCDate() === d
  );
}

async function fetchEventsAndNoticesForIsr(targetDate: string): Promise<{
  events: Event[];
  notices: Notice[];
  eventsError: boolean;
}> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return { events: [], notices: [], eventsError: true };
  }

  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          next: { revalidate: 300 },
          signal: AbortSignal.timeout(6000),
        }),
    },
  });

  const [eventsRes, noticesRes] = await Promise.allSettled([
    supabase
      .from('events')
      .select('*')
      .eq('date', targetDate)
      .order('time', { ascending: true }),
    supabase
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

export default async function PortalIsrDayPage({
  params,
}: {
  params: Promise<{ date: string }>;
}) {
  const { date } = await params;
  if (!isValidDateStr(date)) {
    notFound();
  }

  const startedPerf = performance.now();
  const { events, notices, eventsError } = await fetchEventsAndNoticesForIsr(date);
  const buildDurationMs = Math.max(
    0,
    Math.round((performance.now() - startedPerf) * 10) / 10
  );
  const generatedAtJst = formatJstTimeHMS(Date.now());
  const region = process.env.VERCEL_REGION || 'local';

  return (
    <div className="min-h-screen bg-gray-100 py-6 px-4">
      <div className="max-w-xl mx-auto">
        <PortalIsrPerfPanel
          targetDate={date}
          generatedAtJst={generatedAtJst}
          buildDurationMs={buildDurationMs}
          region={region}
          eventsError={eventsError}
        />

        <div className="bg-white rounded-lg shadow-md p-6">
          <h1 className="text-2xl font-bold text-center text-gray-800 border-b-2 border-blue-500 pb-3 mb-4">
            福岡イベント情報
          </h1>

          {/* アプリ化ガイドページへの誘導リンク */}
          <div className="mb-6 text-center animate-fade-in">
            <Link
              href="/help/install"
              className="inline-flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 hover:text-blue-800 text-xs font-bold px-4 py-2 rounded-full transition-colors border border-blue-100 shadow-sm"
            >
              <span>📱</span>
              <span>スマホのホーム画面に追加（アプリ化）する</span>
              <span className="text-[10px]">➔</span>
            </Link>
          </div>

          {/* 天気（高さ固定・非ブロッキングでCLSゼロ＆イベント表示を待たせない） */}
          <PortalWeatherClient />

          {/* お知らせバナー（ISR焼き込み済み） */}
          {notices.map((notice) => (
            <div
              key={notice.id}
              className="bg-amber-50 border-l-4 border-amber-400 p-4 rounded-lg mb-6 shadow-sm"
            >
              <h3 className="font-bold text-amber-800 text-sm mb-2">
                {notice.title}
              </h3>
              <p className="text-xs text-amber-700 leading-relaxed whitespace-pre-wrap">
                {notice.body}
              </p>
            </div>
          ))}

          {/* 本日のイベントコンテンツ（ISR焼き込み済み） */}
          <EventSection
            title={`${formatDateJaServer(date)}のイベント`}
            events={events}
            loading={false}
            emptyMessage={
              eventsError
                ? '現在イベント情報の取得に失敗しました。時間をおいて再読み込みしてください。'
                : '本日の掲載イベントは見つかりませんでした。'
            }
          />

          <VenueList />

          <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-lg text-center mb-6 shadow-sm">
            <h3 className="font-bold text-emerald-800 text-sm mb-1">
              📅 月間カレンダー表示
            </h3>
            <p className="text-xs text-emerald-700 mb-3">
              イベント情報を月間カレンダー形式で確認できます
            </p>
            <Link
              href="/"
              className="inline-block bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm py-2 px-6 rounded transition-colors shadow-sm"
            >
              月間カレンダーを開く
            </Link>
          </div>

          <FeedbackBox />

          <div className="bg-slate-50 border border-slate-200 p-4 rounded-lg text-center mb-6 shadow-sm">
            <h3 className="font-bold text-slate-800 text-sm mb-1">
              🚖 運行管理者・タクシー事業者の皆様へ
            </h3>
            <p className="text-xs text-slate-600 mb-3">
              営業所の点呼場や休憩室に掲示できる「A4案内チラシ」を印刷できます
            </p>
            <Link
              href="/business"
              className="inline-block bg-slate-600 hover:bg-slate-700 text-white font-bold text-sm py-2 px-6 rounded transition-colors shadow-sm"
            >
              掲示用チラシの印刷はこちら
            </Link>
          </div>

          <div className="bg-blue-50 border border-blue-100 p-4 rounded-lg text-center mb-6 shadow-sm">
            <h3 className="font-bold text-blue-800 text-sm mb-1">
              ✍️ 運営ドライバーのぼちぼち日記
            </h3>
            <p className="text-xs text-blue-700 mb-3">
              福岡でタクシーを走りながら、アプリ開発や日常の出来事をのほほんと綴ります
            </p>
            <Link
              href="/blog"
              className="inline-block bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm py-2 px-6 rounded transition-colors shadow-sm"
            >
              日記一覧を読む
            </Link>
          </div>

          <AppFooter />
        </div>
      </div>
    </div>
  );
}
