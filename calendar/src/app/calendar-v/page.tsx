import type { Metadata } from 'next';
import { getCalendarInitialServerData } from '@/lib/calendarServerData';
import { CalendarVClient } from './CalendarVClient';

export const dynamic = 'force-dynamic';
export const preferredRegion = 'hnd1';

export const metadata: Metadata = {
  title: '福岡イベントカレンダー（Ver.4.16 比較検証版）',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function CalendarVPage() {
  const { initialYear, initialMonth, todayJst, monthEvents, metrics } =
    await getCalendarInitialServerData();

  return (
    <CalendarVClient
      initialYear={initialYear}
      initialMonth={initialMonth}
      todayJst={todayJst}
      initialMonthEvents={monthEvents}
      metrics={metrics}
    />
  );
}
