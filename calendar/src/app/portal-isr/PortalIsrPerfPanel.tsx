'use client';

import { useEffect, useState } from 'react';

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

export function PortalIsrPerfPanel({
  targetDate,
  generatedAtJst,
  buildDurationMs,
  region,
  eventsError,
}: {
  targetDate: string;
  generatedAtJst: string;
  buildDurationMs: number;
  region: string;
  eventsError: boolean;
}) {
  const [stats, setStats] = useState<ClientPerfStats>({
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
      aria-label="Ver.4.16 ISR実験 パフォーマンス実測パネル"
      className="mb-4 rounded-lg bg-slate-900 text-slate-100 p-3 text-xs font-mono shadow-sm border border-purple-500/60"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-700">
        <div className="flex items-center gap-1.5">
          <span className="px-1.5 py-0.5 rounded bg-purple-600 text-white font-bold text-[10px]">
            ISR実験
          </span>
          <span className="font-semibold text-slate-200">
            Proxy × 日付別ISR ({region})
          </span>
        </div>
        <div className="flex items-center gap-1.5">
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
            href="/portal-v"
            className="px-2 py-0.5 rounded border border-slate-500 hover:bg-slate-800 text-slate-200 text-[11px] font-sans"
          >
            SSR
          </a>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
        <div>
          <span className="text-slate-400">イベント表示完了: </span>
          <span className="text-emerald-300 font-bold">
            {stats.dclMs !== null ? `${stats.dclMs} ms` : '...'}
          </span>
        </div>
        <div>
          <span className="text-slate-400">TTFB: </span>
          <span className="text-sky-300 font-bold">
            {stats.ttfbMs !== null ? `${stats.ttfbMs} ms` : '...'}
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
          <span className="text-emerald-300 font-bold">
            {stats.cls.toFixed(3)}
          </span>
        </div>

        <div>
          <span className="text-slate-400">HTML焼付時刻: </span>
          <span className="text-purple-300 font-bold">{generatedAtJst}</span>
        </div>
        <div>
          <span className="text-slate-400">初回焼付処理: </span>
          <span className={eventsError ? 'text-red-400 font-bold' : 'text-slate-200'}>
            {eventsError ? 'ERROR' : `${buildDurationMs} ms`}
          </span>
        </div>

        <div className="col-span-2 text-[10px] text-slate-400 pt-0.5">
          対象日付キー: {targetDate}（F5で「HTML焼付時刻」が動かなければ CDN直返し＝昼寝なし！）
        </div>
      </div>
    </section>
  );
}
