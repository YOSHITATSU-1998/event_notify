import Link from 'next/link';
import { APP_DESCRIPTION } from '@/lib/constants';

/**
 * AppFooter - 全公開ページ共通フッター
 * ポータル・カレンダー・ぼちぼち日記および信頼性ページ（運営者情報・ポリシー・お問い合わせ）への導線を集約。
 */
export default function AppFooter() {
  return (
    <footer className="border-t border-gray-200 pt-5 mt-8 text-center text-xs text-gray-500 space-y-2.5">
      <p>{APP_DESCRIPTION}</p>
      <p className="font-semibold text-gray-700">
        Developed by YOSHITATSU NAKAHARA
      </p>
      <p>© 2026 All Rights Reserved.</p>

      {/* 主要コンテンツ導線 */}
      <nav aria-label="主要ページ" className="pt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
        <Link
          href="/portal"
          className="text-sky-600 hover:text-sky-800 hover:underline font-medium"
        >
          📅 今日のイベント
        </Link>
        <span className="text-gray-300" aria-hidden="true">|</span>
        <Link
          href="/"
          className="text-sky-600 hover:text-sky-800 hover:underline font-medium"
        >
          🗓️ カレンダー
        </Link>
        <span className="text-gray-300" aria-hidden="true">|</span>
        <Link
          href="/blog"
          className="text-blue-600 hover:text-blue-800 hover:underline font-medium"
        >
          ✍️ ぼちぼち日記
        </Link>
      </nav>

      {/* ガイド・事業者向け・管理導線 */}
      <nav aria-label="ご案内" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
        <Link
          href="/help/guide"
          className="text-blue-500 hover:text-blue-700 hover:underline font-medium"
        >
          📖 ご利用ガイド
        </Link>
        <span className="text-gray-300" aria-hidden="true">|</span>
        <Link
          href="/business"
          className="text-emerald-600 hover:text-emerald-800 hover:underline font-medium"
        >
          🚖 事業者様へ
        </Link>
        <span className="text-gray-300" aria-hidden="true">|</span>
        <Link
          href="/admin"
          className="text-gray-400 hover:text-gray-600 hover:underline"
        >
          管理者ページ
        </Link>
      </nav>

      {/* 運営者情報・ポリシー・お問い合わせ */}
      <nav aria-label="サイト情報" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] text-gray-400">
        <Link
          href="/about"
          className="hover:underline hover:text-gray-600"
        >
          運営者情報
        </Link>
        <span className="text-gray-200" aria-hidden="true">|</span>
        <Link
          href="/privacy-policy"
          className="hover:underline hover:text-gray-600"
        >
          プライバシーポリシー
        </Link>
        <span className="text-gray-200" aria-hidden="true">|</span>
        <Link
          href="/contact"
          className="hover:underline hover:text-gray-600"
        >
          お問い合わせ
        </Link>
      </nav>
    </footer>
  );
}
