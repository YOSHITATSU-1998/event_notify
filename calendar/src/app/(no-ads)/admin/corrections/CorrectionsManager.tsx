'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  AdminCorrectionItem,
  AdminFilterStatus,
  AdminSortOrder,
  AdminStatusCounts,
} from '@/lib/eventCorrections/types';

type AdminCorrectionsApiResponse = {
  status: 'ok';
  is_shadow_mode: boolean;
  filter_status: AdminFilterStatus;
  sort_order: AdminSortOrder;
  fetched_at_jst: string;
  fetched_at_iso: string;
  counts: AdminStatusCounts;
  items: AdminCorrectionItem[];
};

const FILTER_TABS: Array<{ key: AdminFilterStatus; label: string }> = [
  { key: 'all', label: 'すべて' },
  { key: 'pending', label: '未審査' },
  { key: 'approved', label: '承認済' },
  { key: 'rejected', label: '却下済' },
  { key: 'revoked', label: '取消済' },
];

function formatTimeLabel(value: string | null): string {
  return value ?? '不明';
}

function formatDateJa(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) {
    return dateStr;
  }
  return `${parts[0]}/${parts[1]}/${parts[2]}`;
}

function renderStatusBadge(item: AdminCorrectionItem) {
  if (item.status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
        🟡 未審査
      </span>
    );
  }
  if (item.status === 'approved') {
    if (item.is_currently_applied) {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300">
          🟢 承認済み・適用中
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-300">
        ⚪ 承認済み・適用対象外
      </span>
    );
  }
  if (item.status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-red-100 text-red-900 border border-red-300">
        🔴 却下済み
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-800 text-white border border-slate-900">
      ⚫ 取消済み
    </span>
  );
}

export function CorrectionsManager({
  initialShadowMode,
}: {
  initialShadowMode: boolean;
}) {
  const router = useRouter();
  const [filterStatus, setFilterStatus] = useState<AdminFilterStatus>('all');
  const [sortOrder, setSortOrder] = useState<AdminSortOrder>('created_desc');
  const [isShadowMode, setIsShadowMode] = useState(initialShadowMode);
  const [counts, setCounts] = useState<AdminStatusCounts>({
    all: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    revoked: 0,
  });
  const [items, setItems] = useState<AdminCorrectionItem[]>([]);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [lastFetchedAtJst, setLastFetchedAtJst] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // 承認取消モーダル状態
  const [revokeTarget, setRevokeTarget] = useState<AdminCorrectionItem | null>(
    null
  );
  const [isRevoking, setIsRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const requestSeqRef = useRef(0);

  const fetchList = useCallback(
    async (status: AdminFilterStatus, sort: AdminSortOrder) => {
      const seq = ++requestSeqRef.current;
      setIsLoading(true);

      try {
        const params = new URLSearchParams({ status, sort });
        const response = await fetch(
          `/api/admin/corrections?${params.toString()}`,
          {
            method: 'GET',
            cache: 'no-store',
            credentials: 'same-origin',
          }
        );

        if (seq !== requestSeqRef.current) {
          return;
        }

        if (response.status === 401 || response.status === 404) {
          router.refresh();
          return;
        }

        if (!response.ok) {
          setFetchError('補正履歴の取得に失敗しました（サーバーエラー）');
          return;
        }

        const data = (await response.json()) as AdminCorrectionsApiResponse;
        if (data.status !== 'ok' || !Array.isArray(data.items)) {
          setFetchError('補正履歴データの形式が不正です');
          return;
        }

        setItems(data.items);
        setCounts(data.counts);
        setIsShadowMode(Boolean(data.is_shadow_mode));
        setLastFetchedAtJst(data.fetched_at_jst);
        setHasLoadedOnce(true);
        setFetchError(null);
      } catch {
        if (seq === requestSeqRef.current) {
          setFetchError('通信エラーのため補正履歴を取得できませんでした');
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [router]
  );

  useEffect(() => {
    void fetchList(filterStatus, sortOrder);
  }, [fetchList, filterStatus, sortOrder]);

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) {
      return;
    }

    setIsRevoking(true);
    setRevokeError(null);

    try {
      const response = await fetch(
        `/api/admin/corrections/${encodeURIComponent(revokeTarget.id)}/revoke`,
        {
          method: 'POST',
          cache: 'no-store',
          credentials: 'same-origin',
        }
      );

      if (response.status === 401 || response.status === 404) {
        setRevokeTarget(null);
        router.refresh();
        return;
      }

      if (!response.ok) {
        const errJson = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        if (errJson?.error === 'not_approved') {
          setRevokeError('この補正はすでに承認済み状態ではありません。一覧を更新してください。');
        } else {
          setRevokeError('承認の取り消しに失敗しました。時間をおいて再度お試しください。');
        }
        return;
      }

      setRevokeTarget(null);
      await fetchList(filterStatus, sortOrder);
    } catch {
      setRevokeError('通信エラーのため承認を取り消せませんでした。');
    } finally {
      setIsRevoking(false);
    }
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await fetch('/api/admin/corrections/session', {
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
    <main className="min-h-screen bg-slate-100 text-slate-900 pb-12">
      <header className="sticky top-0 z-10 bg-white border-b border-slate-200 shadow-xs">
        <div className="max-w-2xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                イベント補正管理
              </h1>
              <Link
                href="/admin"
                className="text-xs text-blue-600 hover:underline"
              >
                ← 管理者TOPへ
              </Link>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void fetchList(filterStatus, sortOrder)}
                disabled={isLoading}
                className="text-xs px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-medium transition-colors"
              >
                {isLoading ? '更新中...' : '手動更新'}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                ログアウト
              </button>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div>
              <span>最終取得: </span>
              <span className="font-mono text-slate-800">
                {lastFetchedAtJst ?? '未取得'}
              </span>
            </div>

            <label className="inline-flex items-center gap-1.5">
              <span className="text-slate-500">並び順:</span>
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as AdminSortOrder)}
                className="border border-slate-300 rounded-md px-2 py-1 text-xs bg-white text-slate-800"
              >
                <option value="created_desc">依頼日時（新しい順）</option>
                <option value="date_asc">開催日順</option>
              </select>
            </label>
          </div>

          {/* 状態フィルタタブ */}
          <nav
            aria-label="状態フィルタ"
            className="mt-3 flex gap-1.5 overflow-x-auto pb-1"
          >
            {FILTER_TABS.map((tab) => {
              const active = filterStatus === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterStatus(tab.key)}
                  className={`flex-shrink-0 text-xs font-medium px-3 py-1.5 rounded-full border transition-colors ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {tab.label} ({counts[tab.key]})
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 pt-4 space-y-3">
        {/* Stage A シャドー運用中バナー */}
        {isShadowMode && (
          <div
            role="status"
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
          >
            <p className="font-bold">
              シャドー運用中・公開サイトには反映されていません
            </p>
            <p className="mt-0.5 text-amber-900">
              現在カレンダーおよびポータルは原本テーブルを参照しています。「承認済み・適用中」は VIEW 上の適用判定結果です。
            </p>
          </div>
        )}

        {/* 取得失敗バナー（直前一覧保持時は古い表示であることを明示） */}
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
            補正履歴を読み込み中...
          </div>
        )}

        {/* 正常取得かつ0件 */}
        {hasLoadedOnce && items.length === 0 && (
          <div className="rounded-xl bg-white border border-slate-200 p-8 text-center">
            <p className="text-sm font-medium text-slate-700">
              該当する補正履歴はありません
            </p>
            <p className="mt-1 text-xs text-slate-500">
              選択中の条件に一致するレコードは 0 件です。
            </p>
          </div>
        )}

        {/* 補正カード一覧 */}
        {items.length > 0 && (
          <div className="space-y-3">
            {items.map((item) => {
              const isSafeHttpsUrl = item.source_url.startsWith('https://');
              return (
                <article
                  key={item.id}
                  className={`rounded-xl bg-white border shadow-xs p-4 space-y-3 ${
                    fetchError ? 'border-amber-300' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {renderStatusBadge(item)}
                    <span className="text-xs font-mono text-slate-500">
                      📅 {formatDateJa(item.snapshot_date)}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-base font-bold text-slate-900 break-words">
                      {item.snapshot_title}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      📍 {item.snapshot_venue}
                    </p>
                  </div>

                  {/* 変更内容テーブル */}
                  <div className="rounded-lg border border-slate-200 overflow-hidden text-xs">
                    <div className="grid grid-cols-3 bg-slate-50 font-semibold text-slate-600 border-b border-slate-200 px-3 py-1.5">
                      <span>変更項目</span>
                      <span>変更前</span>
                      <span>変更後</span>
                    </div>
                    <div className="grid grid-cols-3 px-3 py-2 items-center">
                      <span className="text-slate-700">開始時刻</span>
                      <span className="font-mono text-slate-600">
                        {formatTimeLabel(item.original_time)}
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {item.corrected_time}
                      </span>
                    </div>
                  </div>

                  {/* 承認済み・適用対象外の補足 */}
                  {item.status === 'approved' && !item.is_currently_applied && (
                    <p className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700">
                      {!item.event_exists
                        ? '現在の原本テーブルに該当イベントが存在しないため、VIEWには適用されていません。'
                        : `現在の原本時刻が「${formatTimeLabel(item.current_original_time)}」へ変化しているため、VIEWでは原本が優先されています。`}
                    </p>
                  )}

                  <div className="space-y-2 text-xs">
                    <div>
                      <p className="font-semibold text-slate-700">訂正理由（依頼側）</p>
                      <p className="text-slate-700 whitespace-pre-wrap break-words mt-0.5">
                        {item.reason}
                      </p>
                    </div>

                    {item.review_comment && (
                      <div>
                        <p className="font-semibold text-slate-700">
                          審査理由
                          {item.reviewed_by ? `（${item.reviewed_by}）` : ''}
                        </p>
                        <p className="text-slate-700 whitespace-pre-wrap break-words mt-0.5">
                          {item.review_comment}
                        </p>
                      </div>
                    )}

                    <div>
                      {isSafeHttpsUrl ? (
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-blue-700 hover:underline font-medium break-all"
                        >
                          🔗 根拠URLを開く
                        </a>
                      ) : (
                        <span className="text-slate-500 break-all">
                          根拠URL: {item.source_url}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 text-[11px] font-mono text-slate-500 space-y-0.5">
                    <div>依頼日時: {item.created_at_jst}</div>
                    {item.reviewed_at_jst && (
                      <div>審査日時: {item.reviewed_at_jst}</div>
                    )}
                    {item.revoked_at_jst && (
                      <div>
                        取消日時: {item.revoked_at_jst}
                        {item.revoked_by ? ` (${item.revoked_by})` : ''}
                      </div>
                    )}
                  </div>

                  {/* 操作ボタンは approved のみに表示 */}
                  {item.status === 'approved' && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRevokeError(null);
                          setRevokeTarget(item);
                        }}
                        className="w-full py-2 px-4 rounded-lg border border-red-300 bg-red-50 hover:bg-red-100 text-red-800 text-sm font-semibold transition-colors"
                      >
                        承認を取り消す
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* 2ステップ確認モーダル */}
      {revokeTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="revoke-dialog-title"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-5 space-y-4">
            <h2
              id="revoke-dialog-title"
              className="text-base font-bold text-red-800"
            >
              ⚠️ 承認を取り消しますか？
            </h2>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5 text-sm">
              <p className="font-bold text-slate-900 break-words">
                {revokeTarget.snapshot_title}
              </p>
              <p className="text-xs text-slate-600">
                📍 {revokeTarget.snapshot_venue} ／ 📅{' '}
                {formatDateJa(revokeTarget.snapshot_date)}
              </p>

              <div className="pt-2 border-t border-slate-200 text-xs">
                <p className="text-slate-600 font-medium">取り消し後の開始時刻表示</p>
                {revokeTarget.is_currently_applied ? (
                  <p className="mt-1 font-mono text-sm font-bold text-slate-900">
                    {revokeTarget.corrected_time} →{' '}
                    {formatTimeLabel(revokeTarget.current_original_time)}
                  </p>
                ) : revokeTarget.event_exists ? (
                  <p className="mt-1 font-mono text-xs text-slate-800">
                    現在の原本値（
                    {formatTimeLabel(revokeTarget.current_original_time)}
                    ）のまま維持されます
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-slate-700">
                    現在、原本テーブルに該当イベントは存在しません
                  </p>
                )}
              </div>
            </div>

            <div className="text-xs text-slate-700 space-y-1">
              <p>
                補正の適用を解除し、スクレイパーが取得した原本の情報に戻します。
              </p>
              <p className="font-semibold text-red-700">
                取り消し後、このイベントへのAIによる再申請は禁止されます。
              </p>
            </div>

            {revokeError && (
              <p
                role="alert"
                className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
              >
                {revokeError}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                disabled={isRevoking}
                className="py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium disabled:opacity-50"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRevoke()}
                disabled={isRevoking}
                className="py-2.5 px-4 rounded-lg bg-red-600 hover:bg-red-700 disabled:bg-red-300 text-white text-sm font-semibold"
              >
                {isRevoking ? '取消中...' : '承認取消を確定'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
