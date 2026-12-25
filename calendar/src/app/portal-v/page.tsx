import type { Metadata } from 'next';
import Link from 'next/link';
import EventSection from '@/components/EventSection';
import VenueList from '@/components/VenueList';
import FeedbackBox from '@/components/FeedbackBox';
import AppFooter from '@/components/AppFooter';
import {
  formatDateJaServer,
  getPortalServerData,
} from '@/lib/portalServerData';
import { PortalPerfPanel } from './PortalPerfPanel';

export const dynamic = 'force-dynamic';
export const preferredRegion = 'hnd1';

export const metadata: Metadata = {
  title: '福岡イベント情報（Ver.4.16 比較検証版）',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function PortalVPage() {
  const { events, notices, weather, metrics } = await getPortalServerData();

  return (
    <div className="min-h-screen bg-gray-100 py-6 px-4">
      <div className="max-w-xl mx-auto">
        {/* Ver.4.16 実測ベンチマークバー */}
        <PortalPerfPanel metrics={metrics} />

        <div className="bg-white rounded-lg shadow-md p-6">
          <h1 className="text-2xl font-bold text-center text-gray-800 border-b-2 border-blue-500 pb-3 mb-4">
            福岡イベント情報
          </h1>

          {/* アプリ化ガイドページへの誘導リンク */}
          <div className="mb-6 text-center animate-fade-in">
            <Link
              href="/help/install"
              className="inline-flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 hover:text-blue-800 text-xs font-bold px-4 py-2 rounded-full transition-colors border border-blue-100 shadow-sm"
            >
              <span>📱</span>
              <span>スマホのホーム画面に追加（アプリ化）する</span>
              <span className="text-[10px]">➔</span>
            </Link>
          </div>

          {/* 天気セクション（サーバー側キャッシュ済み・初期HTMLに含めてCLSゼロ） */}
          {weather && (
            <div className="flex justify-center items-center gap-2.5 bg-sky-50 border border-sky-100 text-sky-800 font-bold p-3 rounded-lg text-lg mb-6 shadow-sm">
              <span className="text-2xl">{weather.icon}</span>
              <span>
                {weather.text} / 気温: {weather.temp}℃
              </span>
              <span className="text-xs text-gray-400 font-normal">
                ({weather.timeStr}更新)
              </span>
            </div>
          )}

          {/* お知らせバナー（サーバー側キャッシュ済み） */}
          {notices.map((notice) => (
            <div
              key={notice.id}
              className="bg-amber-50 border-l-4 border-amber-400 p-4 rounded-lg mb-6 shadow-sm"
            >
              <h3 className="font-bold text-amber-800 text-sm mb-2">
                {notice.title}
              </h3>
              <p className="text-xs text-amber-700 leading-relaxed whitespace-pre-wrap">
                {notice.body}
              </p>
            </div>
          ))}

          {/* 本日のイベントコンテンツ（サーバー側キャッシュ済み・loading=falseで即表示） */}
          <EventSection
            title={`${formatDateJaServer(metrics.todayJst)}のイベント`}
            events={events}
            loading={false}
            emptyMessage={
              metrics.eventsError
                ? '現在イベント情報の取得に失敗しました。時間をおいて再読み込みしてください。'
                : '本日の掲載イベントは見つかりませんでした。'
            }
          />

          {/* 対応会場セクション */}
          <VenueList />

          {/* カレンダーリンク */}
          <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-lg text-center mb-6 shadow-sm">
            <h3 className="font-bold text-emerald-800 text-sm mb-1">
              📅 月間カレンダー表示
            </h3>
            <p className="text-xs text-emerald-700 mb-3">
              イベント情報を月間カレンダー形式で確認できます
            </p>
            <Link
              href="/"
              className="inline-block bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm py-2 px-6 rounded transition-colors shadow-sm"
            >
              月間カレンダーを開く
            </Link>
          </div>

          {/* ご意見・ご要望 */}
          <FeedbackBox />

          {/* 事業者様向け案内 */}
          <div className="bg-slate-50 border border-slate-200 p-4 rounded-lg text-center mb-6 shadow-sm">
            <h3 className="font-bold text-slate-800 text-sm mb-1">
              🚖 運行管理者・タクシー事業者の皆様へ
            </h3>
            <p className="text-xs text-slate-600 mb-3">
              営業所の点呼場や休憩室に掲示できる「A4案内チラシ」を印刷できます
            </p>
            <Link
              href="/business"
              className="inline-block bg-slate-600 hover:bg-slate-700 text-white font-bold text-sm py-2 px-6 rounded transition-colors shadow-sm"
            >
              掲示用チラシの印刷はこちら
            </Link>
          </div>

          {/* ブログコラムリンク */}
          <div className="bg-blue-50 border border-blue-100 p-4 rounded-lg text-center mb-6 shadow-sm">
            <h3 className="font-bold text-blue-800 text-sm mb-1">
              ✍️ 運営ドライバーのぼちぼち日記
            </h3>
            <p className="text-xs text-blue-700 mb-3">
              福岡でタクシーを走りながら、アプリ開発や日常の出来事をのほほんと綴ります
            </p>
            <Link
              href="/blog"
              className="inline-block bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm py-2 px-6 rounded transition-colors shadow-sm"
            >
              日記一覧を読む
            </Link>
          </div>

          {/* 共通フッター */}
          <AppFooter />
        </div>
      </div>
    </div>
  );
}
