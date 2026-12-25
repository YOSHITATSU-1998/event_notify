import { CalendarClient } from '@/components/CalendarClient';
import {
  fetchCalendarMonthIsrData,
  getJstTodayDateStr,
  PUBLIC_EVENTS_TABLE,
} from '@/lib/publicEventsIsr';

export const dynamic = 'force-dynamic';

/**
 * 通常アクセスは src/proxy.ts により /calendar/day/YYYY-MM-DD（5分ISR）へ内部リライトされる。
 * 本ページは Proxy 非経由アクセス時の安全なフォールバックとして機能する。
 */
export default async function HomePage() {
  const todayJst = getJstTodayDateStr();
  const [yStr, mStr] = todayJst.split('-');
  const initialYear = Number(yStr);
  const initialMonth = Number(mStr) - 1;

  const { events } = await fetchCalendarMonthIsrData(initialYear, initialMonth);

  return (
    <CalendarClient
      todayJst={todayJst}
      initialYear={initialYear}
      initialMonth={initialMonth}
      initialMonthEvents={events}
      eventsTableName={PUBLIC_EVENTS_TABLE}
    />
  );
}
