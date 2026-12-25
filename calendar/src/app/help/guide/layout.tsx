import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'ご利用ガイド',
  description:
    '福岡市内のタクシードライバー向けに作られた、主要7会場（8系統）のイベントスケジュール確認・売上管理・シフト入力ツールの使い方ガイドです。',
  alternates: {
    canonical: '/help/guide',
  },
  openGraph: {
    title: 'ご利用ガイド | 福岡イベントカレンダー',
    description:
      '福岡イベントカレンダーおよび売上管理・シフト入力ツールの使い方ガイドです。',
    url: '/help/guide',
    type: 'website',
  },
};

export default function GuideLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
