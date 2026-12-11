import { NextRequest, NextResponse } from 'next/server';
import {
  fetchPublicEventsByDate,
  formatJstIsoNow,
  validateDateParam,
} from '@/lib/eventsApi';

export const dynamic = 'force-dynamic';

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

function jsonResponse(body: unknown, status: number): NextResponse {
  return new NextResponse(JSON.stringify(body), {
    status,
    headers: JSON_HEADERS,
  });
}

export async function GET(request: NextRequest) {
  const dateValues = request.nextUrl.searchParams.getAll('date');
  const targetDate = validateDateParam(dateValues);

  if (!targetDate) {
    return jsonResponse(
      { status: 'error', error: 'invalid_date' },
      400
    );
  }

  try {
    const events = await fetchPublicEventsByDate(targetDate);

    return jsonResponse(
      {
        status: 'ok',
        target_date: targetDate,
        generated_at: formatJstIsoNow(),
        event_count: events.length,
        events,
      },
      200
    );
  } catch {
    console.error('[api/events] Failed to fetch events');
    return jsonResponse(
      { status: 'error', error: 'fetch_failed' },
      503
    );
  }
}
