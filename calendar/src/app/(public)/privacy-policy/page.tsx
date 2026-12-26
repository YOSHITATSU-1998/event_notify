import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'プライバシーポリシー',
  description:
    '福岡イベントカレンダーにおける広告配信（Google AdSense）、Cookie、アクセス解析（Vercel Analytics）、天気情報・動画・記事配信の外部通信、ブラウザ内保存（LocalStorage）、免責事項に関するプライバシーポリシーです。',
  alternates: {
    canonical: '/privacy-policy',
  },
  openGraph: {
    title: 'プライバシーポリシー | 福岡イベントカレンダー',
    description:
      '福岡イベントカレンダーの広告配信・Cookie・外部通信・データ取り扱い・免責事項について記載しています。',
    url: '/privacy-policy',
    type: 'website',
  },
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-xl mx-auto bg-white rounded-lg shadow-md p-6">

        {/* ヘッダー */}
        <div className="flex items-center justify-between mb-6 border-b border-gray-100 pb-4">
          <Link
            href="/"
            className="text-gray-600 hover:text-gray-800 font-medium flex items-center gap-1 text-sm bg-gray-100 px-3 py-2 rounded-lg"
          >
            <span>←</span>
            <span>戻る</span>
          </Link>
          <h1 className="text-lg font-bold text-gray-800">プライバシーポリシー</h1>
          <div className="w-16"></div> {/* 左右対称にするためのダミー */}
        </div>

        <div className="space-y-6 text-sm text-gray-700 leading-relaxed">

          <section className="space-y-2">
            <h2 className="font-bold text-gray-900 text-base border-l-4 border-blue-500 pl-2">
              広告の配信について
            </h2>
            <p>
              当サイトでは、サイトの維持・運営のため、Googleが提供する広告配信サービス「Google AdSense」の導入を予定しています。なお、広告配信の開始前であっても、導入準備や動作確認等のために広告関連スクリプトを読み込む場合があります。
            </p>
            <p>
              Googleを含む第三者配信事業者は、Cookieを使用して、利用者が当サイトやその他のウェブサイトに過去にアクセスした際の情報に基づき、広告を配信することがあります。
            </p>
            <p>
              Googleの広告Cookieを使用することで、Googleおよびそのパートナーは、利用者の興味や関心に応じた広告を表示することができます。
            </p>
            <p>
              また、広告配信やその効果測定、不正利用防止などのため、第三者配信事業者がCookieの保存・読み取りを行うほか、ウェブビーコン、IPアドレス、ブラウザや端末に関する情報などを取得・利用する場合があります。
            </p>
            <p>
              利用者はGoogleの広告設定から、パーソナライズド広告を無効にすることができます。Googleによるデータの取り扱いについては、以下の公式ページをご確認ください。
            </p>
            <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm pt-1">
              <li>
                <a
                  href="https://www.google.com/settings/ads"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:underline"
                >
                  Googleの広告設定
                </a>
              </li>
              <li>
                <a
                  href="https://policies.google.com/technologies/partner-sites?hl=ja"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:underline"
                >
                  Googleのサービスを使用するサイトやアプリから収集した情報のGoogleによる使用
                </a>
              </li>
              <li>
                <a
                  href="https://policies.google.com/technologies/ads?hl=ja"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:underline"
                >
                  Googleの広告に関するポリシー
                </a>
              </li>
              <li>
                <a
                  href="https://policies.google.com/privacy?hl=ja"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:underline"
                >
                  Googleプライバシーポリシー
                </a>
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-bold text-gray-900 text-base border-l-4 border-blue-500 pl-2">
              アクセス解析ツールについて
            </h2>
            <p>
              当サイトでは、サイトの利用状況を把握し、より良いサービスを提供するために「Vercel Analytics」を利用しています。
            </p>
            <p>
              Vercel Analyticsは個人を特定する情報（氏名や正確な位置情報など）を含まない形で、匿名化されたアクセスログ（閲覧ページ、ブラウザの種類、アクセス日時など）を収集します。収集されたデータはサイトの改善・分析のみに使用されます。詳細は
              <a
                href="https://vercel.com/docs/analytics/privacy-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline mx-1"
              >
                Vercel Analytics プライバシーポリシー
              </a>
              をご確認ください。
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-bold text-gray-900 text-base border-l-4 border-blue-500 pl-2">
              天気情報の取得について
            </h2>
            <p>
              当サイトでは、福岡市の天気情報を表示するため、Open-Meteoの気象情報サービスを利用しています。
            </p>
            <p>
              天気情報の取得には福岡市の固定座標を使用しており、利用者の端末のGPS位置情報は使用していません。
            </p>
            <p>
              情報取得時には、IPアドレスやブラウザ情報など、通常のインターネット通信に伴う情報がサービス提供元に送信される場合があります。
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-bold text-gray-900 text-base border-l-4 border-blue-500 pl-2">
              動画コンテンツについて
            </h2>
            <p>
              当サイトでは、利用方法の説明などを目的として、Googleが提供するYouTubeの動画を埋め込んでいます。
            </p>
            <p>
              動画の表示や再生に伴い、IPアドレスや端末情報、視聴に関する情報などがGoogleに送信される場合があります。詳細については
              <a
                href="https://policies.google.com/privacy?hl=ja"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline mx-1"
              >
                Googleプライバシーポリシー
              </a>
              をご確認ください。
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-bold text-gray-900 text-base border-l-4 border-blue-500 pl-2">
              イベント情報・記事の配信について
            </h2>
            <p>
              当サイトでは、イベント情報の管理・配信にSupabaseを、ブログ記事の管理・配信にmicroCMSを利用しています。
            </p>
            <p>
              カレンダーの表示月を変更した際や、記事内の画像を読み込む際などに、利用者のブラウザから各サービスへ直接通信し、IPアドレスやブラウザ情報などが送信される場合があります。
            </p>
            <p>
              これらの情報取得に際して、売上管理やシフト管理の入力内容を送信する処理はありません。
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-bold text-gray-900 text-base border-l-4 border-blue-500 pl-2">
              ブラウザ内保存（LocalStorage）について
            </h2>
            <p>
              当サイトの個人向け機能（売上管理・シフト入力）で入力されたデータは、外部サーバーには一切送信されず、ご利用中の端末（ブラウザのLocalStorage）内にのみ保存されます。なお、これらの入力内容と、上記「アクセス解析ツールについて」に記載したページ閲覧に伴う匿名アクセス解析情報は明確に区別されており、入力内容が解析ツール等へ送信されることはありません。
            </p>
            <p>
              ブラウザの履歴・サイトデータの削除や端末変更によりデータが消去される場合がありますので、あらかじめご了承ください。
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-bold text-gray-900 text-base border-l-4 border-blue-500 pl-2">
              お問い合わせにおける個人情報の取り扱いについて
            </h2>
            <p>
              当サイトのお問い合わせフォームよりいただいた内容や連絡先等の情報は、お問い合わせへの回答およびサイトの品質改善の目的にのみ使用し、法令に基づく場合を除き第三者へ提供することはありません。
            </p>
            <p>
              お問い合わせフォームにはGoogleフォームを利用しています。フォームの利用に際しては、
              <a
                href="https://policies.google.com/privacy?hl=ja"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline mx-1"
              >
                Googleプライバシーポリシー
              </a>
              も適用されます。
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-bold text-gray-900 text-base border-l-4 border-blue-500 pl-2">
              免責事項
            </h2>
            <p>
              当サイトに掲載されている情報（イベントスケジュール、開始時刻、天気情報など）は、可能な限り正確な情報を掲載するよう努めておりますが、その完全性、正確性を保証するものではありません。
            </p>
            <p>
              イベントの急な中止、延期、内容変更、および当サイトの情報を利用したことによって生じたトラブルやいかなる損失・損害についても、当サイト運営者は一切の責任を負いかねますのでご了承ください。必ず公式のイベント情報も併せてご確認ください。
            </p>
          </section>

          <section className="space-y-2 pt-2 border-t border-gray-100">
            <h2 className="font-bold text-gray-900 text-base border-l-4 border-blue-500 pl-2">
              運営者情報・改定履歴
            </h2>
            <p className="text-xs text-gray-600">
              運営者情報や連絡窓口については
              <Link href="/about" className="text-blue-600 hover:underline mx-1">
                運営者情報ページ
              </Link>
              および
              <Link href="/contact" className="text-blue-600 hover:underline mx-1">
                お問い合わせページ
              </Link>
              をご確認ください。
            </p>
            <p className="text-xs text-gray-500">
              策定：2026年6月15日 ／ 改定：2026年12月26日
            </p>
          </section>

        </div>
      </div>
    </div>
  );
}
