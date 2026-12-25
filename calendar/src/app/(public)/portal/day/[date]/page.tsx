import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PortalDayView } from '@/components/PortalDayView';
import {
  addDaysToDateStr,
  fetchPortalDayIsrData,
  getJstTodayDateStr,
  isValidDateStr,
} from '@/lib/publicEventsIsr';

export const revalidate = 300;
export const dynamicParams = true;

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

export function generateStaticParams() {
  const today = getJstTodayDateStr();
  return [{ date: today }, { date: addDaysToDateStr(today, 1) }];
}

export default async function PortalDayPage({
  params,
}: {
  params: Promise<{ date: string }>;
}) {
  const { date } = await params;
  if (!isValidDateStr(date)) {
    notFound();
  }

  const { events, notices, eventsError } = await fetchPortalDayIsrData(date);

  return (
    <PortalDayView
      targetDate={date}
      events={events}
      notices={notices}
      eventsError={eventsError}
    />
  );
}
