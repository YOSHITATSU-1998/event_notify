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
 * Ver.4.16 本番 Proxy（旧 Middleware）。
 * `/` と `/portal` の2パスのみを裏側で JST 日付別の ISR ルートへ内部リライトし、
 * JST 00:00 の日付跨ぎ事故ゼロとページ丸ごと ISR（CDN配信）を両立する。
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const todayJst = getJstTodayDateStr();
  const rewriteUrl = request.nextUrl.clone();

  if (pathname === '/') {
    rewriteUrl.pathname = `/calendar/day/${todayJst}`;
    return NextResponse.rewrite(rewriteUrl);
  }

  if (pathname === '/portal') {
    rewriteUrl.pathname = `/portal/day/${todayJst}`;
    return NextResponse.rewrite(rewriteUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/', '/portal'],
};
