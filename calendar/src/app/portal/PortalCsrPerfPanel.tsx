'use client';

import { useEffect, useState } from 'react';

type CsrPerfStats = {
  ttfbMs: number | null;
  dclMs: number | null;
  loadMs: number | null;
  cls: number;
};

type LayoutShiftEntry = PerformanceEntry & {
  value: number;
  hadRecentInput: boolean;
};

export function PortalCsrPerfPanel({
  eventsReadyMs,
  eventsFetchMs,
  weatherReadyMs,
  isLoadingEvents,
}: {
  eventsReadyMs: number | null;
  eventsFetchMs: number | null;
  weatherReadyMs: number | null;
  isLoadingEvents: boolean;
}) {
  const [stats, setStats] = useState<CsrPerfStats>({
    ttfbMs: null,
    dclMs: null,
    loadMs: null,
    cls: 0,
  });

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

      setStats((prev) => ({ ...prev, ttfbMs, dclMs, loadMs }));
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
          setStats((prev) => ({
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

  return (
    <section
      aria-label="現行ポータル パフォーマンス実測パネル"
      className="mb-4 rounded-lg bg-slate-900 text-slate-100 p-3 text-xs font-mono shadow-sm border border-slate-700"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-700">
        <div className="flex items-center gap-1.5">
          <span className="px-1.5 py-0.5 rounded bg-amber-600 text-white font-bold text-[10px]">
            現行 /portal
          </span>
          <span className="font-semibold text-slate-200">
            CSR（ブラウザ取得）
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
            href="/portal-v"
            className="px-2 py-0.5 rounded border border-slate-500 hover:bg-slate-800 text-slate-200 text-[11px] font-sans"
          >
            SSR
          </a>
          <a
            href="/portal-isr"
            className="px-2 py-0.5 rounded border border-purple-400/70 hover:bg-slate-800 text-purple-200 text-[11px] font-sans"
          >
            ISR
          </a>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
        <div>
          <span className="text-slate-400">イベント表示完了: </span>
          <span className="text-amber-300 font-bold">
            {isLoadingEvents || eventsReadyMs === null
              ? '計測中...'
              : `${eventsReadyMs} ms`}
          </span>
        </div>
        <div>
          <span className="text-slate-400">DB通信単体: </span>
          <span className="text-amber-300 font-bold">
            {eventsFetchMs !== null ? `${eventsFetchMs} ms` : '...'}
          </span>
        </div>

        <div>
          <span className="text-slate-400">TTFB: </span>
          <span className="text-sky-300 font-bold">
            {stats.ttfbMs !== null ? `${stats.ttfbMs} ms` : '...'}
          </span>
        </div>
        <div>
          <span className="text-slate-400">初期描画(DCL): </span>
          <span className="text-sky-300 font-bold">
            {stats.dclMs !== null ? `${stats.dclMs} ms` : '...'}
          </span>
        </div>

        <div>
          <span className="text-slate-400">完了(Load): </span>
          <span className="text-sky-300 font-bold">
            {stats.loadMs !== null ? `${stats.loadMs} ms` : '...'}
          </span>
        </div>
        <div>
          <span className="text-slate-400">画面ズレ(CLS): </span>
          <span
            className={
              stats.cls > 0.05
                ? 'text-red-400 font-bold'
                : 'text-emerald-300 font-bold'
            }
          >
            {stats.cls.toFixed(3)}
          </span>
        </div>

        <div className="col-span-2">
          <span className="text-slate-400">天気表示完了: </span>
          <span className="text-slate-200">
            {weatherReadyMs !== null ? `${weatherReadyMs} ms` : '取得中...'}
          </span>
        </div>
      </div>
    </section>
  );
}
