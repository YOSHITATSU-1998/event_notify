import type { ReactNode } from 'react';
import { Geist, Geist_Mono } from 'next/font/google';
import { Analytics } from '@vercel/analytics/react';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export function RootHtmlShell({
  children,
  includeAdSenseScript,
}: {
  children: ReactNode;
  includeAdSenseScript: boolean;
}) {
  return (
    <html lang="ja">
      {/* eslint-disable-next-line @next/next/no-head-element */}
      <head>
        {/* Google AdSense 所有権確認用メタタグ（全Route Group共通で維持） */}
        <meta name="google-adsense-account" content="ca-pub-2581133893639149" />
        {/* Google AdSense 広告スクリプト（公開コンテンツ用Route Groupのみ出力） */}
        {includeAdSenseScript && (
          <script
            async
            src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2581133893639149"
            crossOrigin="anonymous"
          ></script>
        )}
        {/* PWA サービスワーカー登録用スクリプト */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').then(
                    function(reg) {
                      console.log('ServiceWorker registered:', reg.scope);
                    },
                    function(err) {
                      console.log('ServiceWorker registration failed:', err);
                    }
                  );
                });
              }
            `,
          }}
        />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
