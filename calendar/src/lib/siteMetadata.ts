import type { Metadata } from 'next';

export const SITE_BASE_METADATA: Metadata = {
  metadataBase: new URL('https://www.fukuoka-events-calendar.com'),
  title: {
    default: '福岡イベントカレンダー',
    template: '%s | 福岡イベントカレンダー',
  },
  description:
    '福岡市内の主要7会場（8系統）のイベント予定・開始時刻を一瞬で確認できる、タクシードライバー向けイベントカレンダーです。',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon-192.png',
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: '福岡イベントカレンダー',
    description:
      '福岡市内の主要7会場（8系統）のイベント予定・開始時刻を一瞬で確認できる、タクシードライバー向けイベントカレンダーです。',
    url: 'https://www.fukuoka-events-calendar.com',
    siteName: '福岡イベントカレンダー',
    locale: 'ja_JP',
    type: 'website',
    images: [
      {
        url: '/icon-192.png',
        width: 192,
        height: 192,
        alt: '福岡イベントカレンダー',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: '福岡イベントカレンダー',
    description:
      '福岡市内の主要7会場（8系統）のイベント予定・開始時刻を一瞬で確認できる、タクシードライバー向けイベントカレンダーです。',
    images: ['/icon-192.png'],
  },
};
