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
  alternates: {
    canonical: '/',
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
