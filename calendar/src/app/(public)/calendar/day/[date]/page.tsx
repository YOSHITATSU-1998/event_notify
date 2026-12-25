import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CalendarClient } from '@/components/CalendarClient';
import {
  addDaysToDateStr,
  fetchCalendarMonthIsrData,
  getJstTodayDateStr,
  isValidDateStr,
  PUBLIC_EVENTS_TABLE,
} from '@/lib/publicEventsIsr';

export const revalidate = 300;
export const dynamicParams = true;

export const metadata: Metadata = {
  title: {
    absolute: '福岡イベントカレンダー | 福岡主要7会場のイベント予定・開始時刻',
  },
  description:
    'マリンメッセ福岡・福岡国際センター・国際会議場・サンパレス・みずほPayPayドーム・ベスト電器スタジアムのイベント日程と開始時刻を月間カレンダーで一覧確認できます。',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: '福岡イベントカレンダー | 福岡主要7会場のイベント予定・開始時刻',
    description:
      'マリンメッセ福岡・PayPayドームなど福岡主要7会場（8系統）のイベント日程と開始時刻を月間カレンダーで確認できます。',
    url: '/',
    type: 'website',
  },
};

export function generateStaticParams() {
  const today = getJstTodayDateStr();
  return [{ date: today }, { date: addDaysToDateStr(today, 1) }];
}

export default async function CalendarDayPage({
  params,
}: {
  params: Promise<{ date: string }>;
}) {
  const { date } = await params;
  if (!isValidDateStr(date)) {
    notFound();
  }

  const [yStr, mStr] = date.split('-');
  const initialYear = Number(yStr);
  const initialMonth = Number(mStr) - 1;

  const { events } = await fetchCalendarMonthIsrData(initialYear, initialMonth);

  return (
    <CalendarClient
      todayJst={date}
      initialYear={initialYear}
      initialMonth={initialMonth}
      initialMonthEvents={events}
      eventsTableName={PUBLIC_EVENTS_TABLE}
    />
  );
}
