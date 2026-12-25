import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'ホーム画面への追加方法（アプリ化ガイド）',
  description:
    'iPhone（Safari）およびAndroid（Chrome）で「福岡イベントカレンダー」をスマホのホーム画面に追加し、アプリ感覚で1タップ起動するための手順ガイドです。',
  alternates: {
    canonical: '/help/install',
  },
  openGraph: {
    title: 'ホーム画面への追加方法（アプリ化ガイド） | 福岡イベントカレンダー',
    description:
      'スマホのホーム画面に福岡イベントカレンダーを追加してアプリ感覚で使う手順をご紹介します。',
    url: '/help/install',
    type: 'website',
  },
};

export default function InstallGuideLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
