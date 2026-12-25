'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export function CorrectionsLoginForm() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!password) {
      setErrorMessage('パスワードを入力してください');
      return;
    }

    setSubmitting(true);
    setErrorMessage('');

    try {
      const response = await fetch('/api/admin/corrections/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ password }),
      });

      if (response.ok) {
        setPassword('');
        router.refresh();
        return;
      }

      if (response.status === 401) {
        setErrorMessage('パスワードが正しくありません');
      } else if (response.status === 404) {
        setErrorMessage('現在、イベント補正管理機能は無効になっています');
      } else {
        setErrorMessage('サーバー設定または認証処理でエラーが発生しました');
      }
    } catch {
      setErrorMessage('認証サーバーとの通信に失敗しました');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-100 flex items-center justify-center px-4 py-8">
      <section className="w-full max-w-sm bg-white rounded-xl shadow-md border border-slate-200 p-6">
        <div className="text-center mb-4">
          <Link href="/admin" className="text-xs text-blue-600 hover:underline">
            ← 管理者ページに戻る
          </Link>
        </div>

        <h1 className="text-xl font-bold text-slate-900 text-center mb-2">
          イベント補正管理
        </h1>
        <p className="text-xs text-slate-600 text-center mb-6">
          管理者パスワードでログインしてください
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="corrections-admin-password"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              管理者パスワード
            </label>
            <input
              id="corrections-admin-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              placeholder="パスワードを入力"
              className="w-full px-3 py-2.5 text-base border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {errorMessage && (
            <p
              role="alert"
              className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
            >
              {errorMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white font-semibold rounded-lg transition-colors"
          >
            {submitting ? '認証中...' : 'ログイン'}
          </button>
        </form>
      </section>
    </main>
  );
}
