import { PortalDayView } from '@/components/PortalDayView';
import {
  fetchPortalDayIsrData,
  getJstTodayDateStr,
} from '@/lib/publicEventsIsr';

export const dynamic = 'force-dynamic';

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
