'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { PortalServerMetrics } from '@/lib/portalServerData';

type ClientPerfStats = {
  ttfbMs: number | null;
  dclMs: number | null;
  loadMs: number | null;
  cls: number;
};

type LayoutShiftEntry = PerformanceEntry & {
  value: number;
  hadRecentInput: boolean;
};

function getClientJstTodayStr(): string {
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const jst = new Date(utc + 3600000 * 9);
  const y = jst.getFullYear();
  const m = String(jst.getMonth() + 1).padStart(2, '0');
  const d = String(jst.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function PortalPerfPanel({
  metrics,
}: {
  metrics: PortalServerMetrics;
}) {
  const router = useRouter();
  const [clientStats, setClientStats] = useState<ClientPerfStats>({
    ttfbMs: null,
    dclMs: null,
    loadMs: null,
    cls: 0,
  });

  // ブラウザ実測（TTFB / DCL / Load / CLS）
  useEffect(() => {
    const readNavTiming = () => {
      const nav = performance.getEntriesByType('navigation')[0] as
        | PerformanceNavigationTiming
        | undefined;
      if (!nav) return;

      const ttfbMs =
        nav.responseStart > 0 && nav.requestStart >= 0
          ? Math.round(nav.responseStart - nav.requestStart)
          : null;
      const dclMs =
        nav.domContentLoadedEventEnd > 0
          ? Math.round(nav.domContentLoadedEventEnd - nav.startTime)
          : null;
      const loadMs =
        nav.loadEventEnd > 0
          ? Math.round(nav.loadEventEnd - nav.startTime)
          : null;

      setClientStats((prev) => ({ ...prev, ttfbMs, dclMs, loadMs }));
    };

    readNavTiming();
    const timer = window.setTimeout(readNavTiming, 300);
    window.addEventListener('load', readNavTiming);

    let observer: PerformanceObserver | null = null;
    if (typeof PerformanceObserver !== 'undefined') {
      try {
        let clsTotal = 0;
        observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const ls = entry as LayoutShiftEntry;
            if (!ls.hadRecentInput && typeof ls.value === 'number') {
              clsTotal += ls.value;
            }
          }
          setClientStats((prev) => ({
            ...prev,
            cls: Math.round(clsTotal * 1000) / 1000,
          }));
        });
        observer.observe({ type: 'layout-shift', buffered: true });
      } catch {
        // 非対応ブラウザは無視
      }
    }

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('load', readNavTiming);
      observer?.disconnect();
    };
  }, []);

  // 日付跨ぎ復帰時の自動更新（00:00 JST 跨ぎで開きっぱなしだった場合用）
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (getClientJstTodayStr() !== metrics.todayJst) {
        router.refresh();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [metrics.todayJst, router]);

  return (
    <section
      aria-label="Ver.4.16 パフォーマンス実測パネル"
      className="mb-4 rounded-lg bg-slate-900 text-slate-100 p-3 text-xs font-mono shadow-sm border border-slate-700"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-700">
        <div className="flex items-center gap-1.5">
          <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold text-[10px]">
            Ver.4.16 試作
          </span>
          <span className="font-semibold text-slate-200">
            SSR + 日付キーキャッシュ ({metrics.region})
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-sans font-medium"
          >
            再計測 (F5)
          </button>
          <a
            href="/portal"
            className="px-2 py-0.5 rounded border border-slate-500 hover:bg-slate-800 text-slate-200 text-[11px] font-sans"
          >
            CSR
          </a>
          <a
            href="/portal-isr"
            className="px-2 py-0.5 rounded border border-purple-400/70 hover:bg-slate-800 text-purple-200 text-[11px] font-sans"
          >
            ISR
          </a>
          <a
            href="/calendar-v"
            className="px-2 py-0.5 rounded border border-slate-500 hover:bg-slate-800 text-slate-200 text-[11px] font-sans"
          >
            /calendar-v
          </a>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
        <div>
          <span className="text-slate-400">イベント表示完了: </span>
          <span className="text-emerald-300 font-bold">
            {clientStats.dclMs !== null ? `${clientStats.dclMs} ms` : '...'}
          </span>
        </div>
        <div>
          <span className="text-slate-400">Server処理: </span>
          <span className="text-emerald-300 font-bold">
            {metrics.serverDurationMs} ms (
            <span
              className={
                metrics.eventsError
                  ? 'text-red-400'
                  : metrics.eventsCacheHit
                    ? 'text-emerald-300'
                    : 'text-amber-300'
              }
            >
              {metrics.eventsError
                ? 'ERR'
                : metrics.eventsCacheHit
                  ? 'HIT'
                  : 'FETCH'}
            </span>
            )
          </span>
        </div>

        <div>
          <span className="text-slate-400">TTFB: </span>
          <span className="text-sky-300 font-bold">
            {clientStats.ttfbMs !== null ? `${clientStats.ttfbMs} ms` : '...'}
          </span>
        </div>
        <div>
          <span className="text-slate-400">初期描画(DCL): </span>
          <span className="text-sky-300 font-bold">
            {clientStats.dclMs !== null ? `${clientStats.dclMs} ms` : '...'}
          </span>
        </div>

        <div>
          <span className="text-slate-400">完了(Load): </span>
          <span className="text-sky-300 font-bold">
            {clientStats.loadMs !== null ? `${clientStats.loadMs} ms` : '...'}
          </span>
        </div>
        <div>
          <span className="text-slate-400">画面ズレ(CLS): </span>
          <span className="text-emerald-300 font-bold">
            {clientStats.cls.toFixed(3)}
          </span>
        </div>

        <div>
          <span className="text-slate-400">DB取得時刻: </span>
          <span className="text-slate-200">
            {metrics.eventsFetchedAtJst ?? '-'}
          </span>
        </div>
        <div>
          <span className="text-slate-400">HTML生成: </span>
          <span className="text-slate-200">{metrics.renderedAtJst}</span>
        </div>
      </div>
    </section>
  );
}
