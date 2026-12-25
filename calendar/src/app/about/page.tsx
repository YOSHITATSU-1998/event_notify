import type { Metadata } from 'next';
import { AboutContent } from './AboutContent';

export const metadata: Metadata = {
  title: 'このサイトについて・運営者情報 | 福岡イベントカレンダー',
  description:
    '福岡の現役タクシードライバーが運営し、自動収集システムとAI（Gemini・ChatGPT）で支える「福岡イベントカレンダー」の開発背景・UXへのこだわり・運営体制をご紹介します。',
  alternates: {
    canonical: '/about',
  },
  openGraph: {
    title: 'このサイトについて・運営者情報 | 福岡イベントカレンダー',
    description:
      '福岡の現役タクシードライバーが運営し、自動収集と複数AI体制で支えるイベントカレンダーの裏側をご紹介します。',
    url: '/about',
    type: 'website',
  },
};

export default function AboutPage() {
  return <AboutContent />;
}
