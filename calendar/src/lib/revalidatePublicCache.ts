import { revalidatePath, revalidateTag } from 'next/cache';
import {
  addDaysToDateStr,
  CACHE_TAG_CALENDAR_EVENTS,
  CACHE_TAG_PORTAL_EVENTS,
  CACHE_TAG_PORTAL_NOTICES,
  CACHE_TAG_PUBLIC_EVENTS,
  getJstTodayDateStr,
} from './publicEventsIsr';

export type RevalidateScope = 'events' | 'notices' | 'all';

/**
 * 公開ポータル・カレンダーの ISR キャッシュをオンデマンドで即時破棄する。
 * Next.js のリクエストコンテキスト外（単体テスト等）では安全にスキップする。
 */
export function revalidatePublicPages(scope: RevalidateScope = 'all'): void {
  const todayJst = getJstTodayDateStr();
  const tomorrowJst = addDaysToDateStr(todayJst, 1);

  try {
    if (scope === 'events' || scope === 'all') {
      revalidateTag(CACHE_TAG_PUBLIC_EVENTS, { expire: 0 });
      revalidateTag(CACHE_TAG_PORTAL_EVENTS, { expire: 0 });
      revalidateTag(CACHE_TAG_CALENDAR_EVENTS, { expire: 0 });
      revalidatePath('/(public)/portal/day/[date]', 'page');
      revalidatePath('/(public)/calendar/day/[date]', 'page');
      revalidatePath(`/portal/day/${todayJst}`);
      revalidatePath(`/portal/day/${tomorrowJst}`);
      revalidatePath(`/calendar/day/${todayJst}`);
      revalidatePath(`/calendar/day/${tomorrowJst}`);
      revalidatePath('/portal');
      revalidatePath('/');
    }

    if (scope === 'notices' || scope === 'all') {
      revalidateTag(CACHE_TAG_PORTAL_NOTICES, { expire: 0 });
      revalidatePath('/(public)/portal/day/[date]', 'page');
      revalidatePath(`/portal/day/${todayJst}`);
      revalidatePath(`/portal/day/${tomorrowJst}`);
      revalidatePath('/portal');
    }
  } catch {
    // 単体テストなど Next.js の静的キャッシュコンテキスト外では無視する
  }
}
