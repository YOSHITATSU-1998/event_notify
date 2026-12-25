import type { Metadata } from 'next';
import { PortalDayView } from '@/components/PortalDayView';
import {
  fetchPortalDayIsrData,
  getJstTodayDateStr,
} from '@/lib/publicEventsIsr';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '今日の福岡イベント情報（速報ポータル）',
  description:
    '本日福岡市内の主要7会場（8系統）で開催されるライブ・コンサート・スポーツ試合・展示会の開始時刻と福岡の天気を1画面で素早く確認できる速報ポータルです。',
  alternates: {
    canonical: '/portal',
  },
  openGraph: {
    title: '今日の福岡イベント情報（速報ポータル） | 福岡イベントカレンダー',
    description:
      '本日福岡市内の主要7会場（8系統）で開催されるイベントと開始時刻・福岡の天気を1画面で確認できます。',
    url: '/portal',
    type: 'website',
  },
};

/**
 * 通常アクセスは src/proxy.ts により /portal/day/YYYY-MM-DD（5分ISR）へ内部リライトされる。
 * 本ページは Proxy 非経由アクセス時の安全なフォールバックとして機能する。
 */
export default async function PortalPage() {
  const todayJst = getJstTodayDateStr();
  const { events, notices, eventsError } = await fetchPortalDayIsrData(todayJst);

  return (
    <PortalDayView
      targetDate={todayJst}
      events={events}
      notices={notices}
      eventsError={eventsError}
    />
  );
}
