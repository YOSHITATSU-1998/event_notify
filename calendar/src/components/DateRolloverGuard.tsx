'use client';

import { useEffect } from 'react';

function getClientJstTodayStr(): string {
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const jst = new Date(utc + 3600000 * 9);
  const y = jst.getFullYear();
  const m = String(jst.getMonth() + 1).padStart(2, '0');
  const d = String(jst.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * ページを開きっぱなしで JST 00:00 を跨いだあとタブへ復帰した際、
 * 最新日の ISR ページへ自動で再読み込みする軽量ガード。
 */
export function DateRolloverGuard({ renderedDateJst }: { renderedDateJst: string }) {
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (getClientJstTodayStr() !== renderedDateJst) {
        window.location.reload();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [renderedDateJst]);

  return null;
}
