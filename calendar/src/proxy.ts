import { NextResponse, type NextRequest } from 'next/server';

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

function getJstTodayDateStr(): string {
  const jst = new Date(Date.now() + JST_OFFSET_MS);
  const year = jst.getUTCFullYear();
  const month = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(jst.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Ver.4.16 ISR 実験用 Proxy（旧 Middleware）。
 * /portal-isr へのアクセスのみを裏側で /portal-isr/day/YYYY-MM-DD へ内部リライトし、
 * JST 00:00 の日付跨ぎ事故ゼロとページ丸ごと ISR（CDN配信）を両立する。
 */
export function proxy(request: NextRequest) {
  const todayJst = getJstTodayDateStr();
  const rewriteUrl = request.nextUrl.clone();
  rewriteUrl.pathname = `/portal-isr/day/${todayJst}`;
  return NextResponse.rewrite(rewriteUrl);
}

export const config = {
  matcher: ['/portal-isr'],
};
