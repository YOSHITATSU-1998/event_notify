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
  alternates: {
    canonical: '/portal',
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
