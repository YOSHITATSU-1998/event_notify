'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AiPostTestReceiptItem, AiPostTestSender } from '@/lib/aiPostTest/types';

const POLL_INTERVAL_MS = 10_000;
const FOCUS_DEBOUNCE_MS = 1_500;

type ReceiptsApiResponse = {
  status: 'ok';
  fetched_at_jst: string;
  fetched_at_iso: string;
  receipts: AiPostTestReceiptItem[];
};

const SENDER_BADGE_STYLES: Record<AiPostTestSender, string> = {
  control: 'bg-slate-100 text-slate-800 border-slate-300',
  gpt: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  gemini: 'bg-blue-50 text-blue-800 border-blue-300',
};

export function AiTestMonitor() {
  const router = useRouter();
  const [receipts, setReceipts] = useState<AiPostTestReceiptItem[]>([]);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [lastFetchedAtJst, setLastFetchedAtJst] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const inFlightRef = useRef(false);
  const lastFetchStartedMsRef = useRef(0);

  const fetchReceipts = useCallback(
    async (options?: { force?: boolean }) => {
      const now = Date.now();
      if (inFlightRef.current) {
        return;
      }
      if (!options?.force && now - lastFetchStartedMsRef.current < FOCUS_DEBOUNCE_MS) {
        return;
      }

      inFlightRef.current = true;
      lastFetchStartedMsRef.current = now;
      setIsLoading(true);

      try {
        const response = await fetch('/api/admin/ai-test/receipts', {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
        });

        if (response.status === 401 || response.status === 404) {
          router.refresh();
          return;
        }

        if (!response.ok) {
          setFetchError('履歴の取得に失敗しました（サーバーエラー）');
          return;
        }

        const data = (await response.json()) as ReceiptsApiResponse;
        if (data.status !== 'ok' || !Array.isArray(data.receipts)) {
          setFetchError('履歴データの形式が不正です');
          return;
        }

        setReceipts(data.receipts);
        setLastFetchedAtJst(data.fetched_at_jst);
        setHasLoadedOnce(true);
        setFetchError(null);
      } catch {
        setFetchError('通信エラーのため履歴を取得できませんでした');
      } finally {
        inFlightRef.current = false;
        setIsLoading(false);
      }
    },
    [router]
  );

  // 表示中のみ10秒ごとに自動再取得 + 画面復帰時の再取得
  useEffect(() => {
    void fetchReceipts({ force: true });

    let intervalId: ReturnType<typeof setInterval> | null = null;

    const startPollingIfVisible = () => {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
      if (document.visibilityState === 'visible') {
        intervalId = setInterval(() => {
          if (document.visibilityState === 'visible') {
            void fetchReceipts({ force: true });
          }
        }, POLL_INTERVAL_MS);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void fetchReceipts();
        startPollingIfVisible();
      } else if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        void fetchReceipts();
      }
    };

    startPollingIfVisible();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      if (intervalId !== null) {
        clearInterval(intervalId);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [fetchReceipts]);

  const toggleExpand = (testId: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [testId]: !prev[testId],
    }));
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await fetch('/api/admin/ai-test/session', {
        method: 'DELETE',
        cache: 'no-store',
        credentials: 'same-origin',
      });
    } finally {
      router.refresh();
      setIsLoggingOut(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-100 text-slate-900 pb-10">
      <header className="sticky top-0 z-10 bg-white border-b border-slate-200 shadow-xs">
        <div className="max-w-2xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-lg font-bold text-slate-900">
              AI通信試験モニター
            </h1>
            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              ログアウト
            </button>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div>
              <span>最終取得: </span>
              <span className="font-mono text-slate-800">
                {lastFetchedAtJst ?? '未取得'}
              </span>
              <span className="ml-2 text-slate-500">（表示中10秒ごと自動更新）</span>
            </div>

            <button
              type="button"
              onClick={() => void fetchReceipts({ force: true })}
              disabled={isLoading}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-medium transition-colors"
            >
              {isLoading ? '更新中...' : '手動更新'}
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 pt-4 space-y-3">
        {/* 取得失敗バナー（直前一覧が残っている場合は古い表示であることを明示） */}
        {fetchError && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
          >
            <p className="font-bold">履歴取得失敗</p>
            <p className="mt-0.5 text-xs">{fetchError}</p>
            {hasLoadedOnce && (
              <p className="mt-1 text-xs font-medium text-red-800">
                ※ 直前に取得した古い一覧を表示しています（最終取得: {lastFetchedAtJst}）
              </p>
            )}
          </div>
        )}

        {/* 初回読み込み中 */}
        {!hasLoadedOnce && isLoading && !fetchError && (
          <div className="rounded-xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
            受信履歴を読み込み中...
          </div>
        )}

        {/* 正常取得かつ0件（取得失敗と明確に区別） */}
        {hasLoadedOnce && receipts.length === 0 && (
          <div className="rounded-xl bg-white border border-slate-200 p-8 text-center">
            <p className="text-sm font-medium text-slate-700">受信履歴なし</p>
            <p className="mt-1 text-xs text-slate-500">
              受信APIへの保存済みレコードはまだありません。
            </p>
          </div>
        )}

        {/* 最新50件カード一覧（降順） */}
        {receipts.length > 0 && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500">
              表示件数: {receipts.length}件（最新50件・受信日時降順）
            </p>

            {receipts.map((item) => {
              const isExpanded = Boolean(expandedIds[item.test_id]);
              const sender = item.payload?.sender;
              const mode = item.payload?.mode;
              const message = item.payload?.message;
              const senderStyle =
                sender && SENDER_BADGE_STYLES[sender]
                  ? SENDER_BADGE_STYLES[sender]
                  : 'bg-slate-100 text-slate-800 border-slate-300';

              return (
                <article
                  key={item.test_id}
                  className={`rounded-xl bg-white border shadow-xs overflow-hidden ${
                    fetchError ? 'border-amber-300' : 'border-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpand(item.test_id)}
                    className="w-full text-left p-4 hover:bg-slate-50 active:bg-slate-100 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <time className="text-xs font-mono font-semibold text-slate-700">
                        {item.received_at_jst}
                      </time>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-xs font-medium px-2 py-0.5 rounded-full border ${senderStyle}`}
                        >
                          {sender ?? '-'}
                        </span>
                        <span className="text-xs font-medium px-2 py-0.5 rounded-full border border-slate-300 bg-slate-50 text-slate-700">
                          {mode ?? '-'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2">
                      <span className="text-[11px] text-slate-500 block">試験ID</span>
                      <p className="text-sm font-mono font-bold text-slate-900 break-all">
                        {item.test_id}
                      </p>
                    </div>

                    <div className="mt-2">
                      <span className="text-[11px] text-slate-500 block">メッセージ</span>
                      <p className="text-sm text-slate-800 whitespace-pre-wrap break-words">
                        {message ?? ''}
                      </p>
                    </div>

                    <div className="mt-3 text-xs text-blue-700 font-medium">
                      {isExpanded ? '▲ JSON全文を閉じる' : '▼ タップしてJSON全文を表示'}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-slate-200 bg-slate-900 text-slate-100 p-3">
                      <pre className="text-xs font-mono whitespace-pre-wrap break-all overflow-x-auto">
                        {JSON.stringify(item.payload, null, 2)}
                      </pre>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
