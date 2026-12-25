'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AppFooter from '@/components/AppFooter';
import { InteractiveOrgChart } from './InteractiveOrgChart';
import { RevealSection } from './RevealSection';

function AnimatedCount({
  target,
  suffix = '',
  durationMs = 900,
}: {
  target: number;
  suffix?: string;
  durationMs?: number;
}) {
  const [value, setValue] = useState(target);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || target <= 0) {
      return;
    }

    let frameId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.max(1, Math.round(eased * target)));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    setValue(0);
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [target, durationMs]);

  return (
    <span>
      {value}
      {suffix}
    </span>
  );
}

const UX_CARDS = [
  {
    emoji: '⚡',
    tag: 'SPEED',
    title: '0.1秒台のサクサク表示',
    description:
      '東京リージョン＋CDNキャッシュ配信を採用。乗務の合間や信号待ちでスマホを開いた「最初の1回」を待たせない軽さにこだわっています。',
    gradient: 'from-amber-50 via-yellow-50 to-white',
    border: 'border-amber-200/90',
    tagClass: 'bg-amber-100 text-amber-800',
    href: '/portal',
    linkLabel: '今日の速報を開く →',
  },
  {
    emoji: '📅',
    tag: 'CALENDAR',
    title: '当月内の日付切替がノータイム',
    description:
      '月間カレンダーは当月分のイベントをまとめて受け取る設計のため、別の日付をタップしても読み込み待ちなしで切り替わります。',
    gradient: 'from-sky-50 via-blue-50 to-white',
    border: 'border-sky-200/90',
    tagClass: 'bg-sky-100 text-sky-800',
    href: '/',
    linkLabel: '月間カレンダーを見る →',
  },
  {
    emoji: '📱',
    tag: 'PWA & ZERO LOGIN',
    title: '登録不要・ホーム画面から即起動',
    description:
      '面倒なアカウント登録やログインは一切なし。スマホのホーム画面に追加すれば、アプリ感覚で1タップ起動できます。',
    gradient: 'from-emerald-50 via-teal-50 to-white',
    border: 'border-emerald-200/90',
    tagClass: 'bg-emerald-100 text-emerald-800',
    href: '/help/install',
    linkLabel: 'ホーム画面追加ガイド →',
  },
  {
    emoji: '🚕',
    tag: 'DRIVER TOOLS',
    title: '売上管理・シフト入力も端末完結',
    description:
      '出勤日や売上メモもカレンダーと連動。入力データはサーバーへ送らず自分のスマホ内（LocalStorage）だけに保存するので安心です。',
    gradient: 'from-indigo-50 via-violet-50 to-white',
    border: 'border-indigo-200/90',
    tagClass: 'bg-indigo-100 text-indigo-800',
    href: '/sales',
    linkLabel: '売上管理を見てみる →',
  },
];

const ACCURACY_PILLARS = [
  {
    emoji: '🛡️',
    title: '原本データは絶対に壊さない',
    body: '公式7会場（8系統）から自動収集した原本データと、AIが提案する補正データは完全に分離して管理。万が一の異常時は原本を優先します。',
  },
  {
    emoji: '⚖️',
    title: '申請AIと審査AIの完全分離',
    body: 'ChatGPT①が訂正を申請し、ChatGPT②が公式ページをゼロから独立再調査して承認・却下。1つのAIの思い込みで誤情報が載るのを防ぎます。',
  },
  {
    emoji: '🧑‍✈️',
    title: '最後のブレーキは必ず人間',
    body: '運営者専用の管理画面からいつでも補正の履歴を確認・取り消し可能。人が取り消したものはAIが二度と復活できない仕組みにしています。',
  },
];

const ROADMAP_ITEMS = [
  {
    step: 'STEP 01',
    emoji: '🕒',
    title: 'AI自動時刻補正の本番公開',
    body: '現在テスト運用（シャドー稼働）中の「ChatGPT①監査 × ChatGPT②独立審査」の安定性を確認した上で、開始時刻「未定」の自動補完を本番カレンダー・ポータルへ順次反映していきます。',
    color: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  {
    step: 'STEP 02',
    emoji: '✍️',
    title: '現場ドライバー目線の記事・コラム充実',
    body: '「運営ドライバーのぼちぼち日記」に加えて、大型イベント開催日の動き方や現場で役立つメモなど、福岡のドライバー同士で活かせる実体験コンテンツを増やしていきます。',
    color: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  {
    step: 'STEP 03',
    emoji: '💬',
    title: '現場の声を取り入れた継続アップデート',
    body: 'お問い合わせやアンケートでいただいた「ここが見やすいともっと助かる」という声を最優先に、小さく速く改善を積み重ねていきます。',
    color: 'bg-amber-100 text-amber-900 border-amber-200',
  },
];

const TECH_STACK = [
  'Next.js 16 (App Router / ISR)',
  'TypeScript',
  'Tailwind CSS',
  'Supabase',
  'Vercel (Tokyo Edge)',
  'Python / GitHub Actions',
  'microCMS',
  'Gemini',
  'ChatGPT',
];

export function AboutContent() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50/70 via-white to-slate-50 text-slate-800">
      {/* 上部ナビゲーション */}
      <header className="sticky top-0 z-20 bg-white/85 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 hover:text-sky-900 bg-sky-50 hover:bg-sky-100 px-3 py-1.5 rounded-full transition-colors"
          >
            <span>←</span>
            <span>カレンダーに戻る</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/portal"
              className="text-xs sm:text-sm font-semibold text-slate-600 hover:text-sky-700 px-3 py-1.5 rounded-full hover:bg-slate-100 transition-colors"
            >
              今日のイベント
            </Link>
            <Link
              href="/blog"
              className="text-xs sm:text-sm font-semibold text-slate-600 hover:text-sky-700 px-3 py-1.5 rounded-full hover:bg-slate-100 transition-colors"
            >
              日記
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-8 pb-14 space-y-12 sm:space-y-16">
        {/* ヒーローセクション */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-sky-100/90 via-white to-amber-100/80 border border-sky-200/80 shadow-sm px-6 py-9 sm:px-10 sm:py-12">
          {/* 背景のやわらかい装飾オーブ */}
          <div
            className="pointer-events-none absolute -top-12 -right-12 w-48 h-48 rounded-full bg-amber-300/30 blur-2xl about-float"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-16 -left-10 w-56 h-56 rounded-full bg-sky-300/30 blur-2xl about-float-delayed"
            aria-hidden="true"
          />

          <div className="relative">
            <div className="inline-flex items-center gap-2 bg-white/90 border border-sky-200 text-sky-800 text-xs font-bold px-3.5 py-1.5 rounded-full shadow-2xs mb-5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              FUKUOKA TAXI × AI PLATFORM
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 leading-tight mb-4">
              福岡の現場を走るドライバーが、
              <span className="bg-gradient-to-r from-sky-600 via-blue-600 to-emerald-600 bg-clip-text text-transparent">
                AIと一緒に育てる
              </span>
              イベントカレンダー
            </h1>

            <p className="text-sm sm:text-base text-slate-700 leading-relaxed max-w-2xl mb-8">
              「今日、マリンメッセや PayPayドームで何があるんだろう？」を、乗務の合間にスマホ1タップで確認できる無料Webサービスです。現場のリアルな困りごとから生まれ、現在は自動収集システムと複数のAIチームで毎日運営しています。
            </p>

            {/* カウントアップする3つの数字カード */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
              <div className="bg-white/90 backdrop-blur-xs rounded-2xl border border-sky-200/80 p-3.5 sm:p-5 text-center shadow-2xs hover:-translate-y-0.5 transition-transform">
                <p className="text-2xl sm:text-3xl font-extrabold text-sky-600">
                  <AnimatedCount target={7} suffix="会場" />
                </p>
                <p className="text-[11px] sm:text-xs font-semibold text-slate-600 mt-1">
                  主要7会場（8系統）を毎日自動巡回
                </p>
              </div>
              <div className="bg-white/90 backdrop-blur-xs rounded-2xl border border-amber-200/80 p-3.5 sm:p-5 text-center shadow-2xs hover:-translate-y-0.5 transition-transform">
                <p className="text-2xl sm:text-3xl font-extrabold text-amber-600">
                  <AnimatedCount target={0} suffix="円" />
                </p>
                <p className="text-[11px] sm:text-xs font-semibold text-slate-600 mt-1">
                  会員登録不要・完全無料で公開
                </p>
              </div>
              <div className="bg-white/90 backdrop-blur-xs rounded-2xl border border-emerald-200/80 p-3.5 sm:p-5 text-center shadow-2xs hover:-translate-y-0.5 transition-transform">
                <p className="text-2xl sm:text-3xl font-extrabold text-emerald-600">
                  <AnimatedCount target={2} suffix="段階" />
                </p>
                <p className="text-[11px] sm:text-xs font-semibold text-slate-600 mt-1">
                  申請×審査のAIチェック体制
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 1. 作るきっかけ */}
        <RevealSection>
          <section className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-amber-100 text-amber-800 font-extrabold text-sm">
                01
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                作るきっかけ
              </h2>
            </div>

            <div className="rounded-3xl bg-white border border-slate-200/90 shadow-sm p-6 sm:p-8 space-y-4 leading-relaxed text-sm sm:text-base text-slate-700">
              <p>
                福岡市内でタクシードライバーとして乗務していると、マリンメッセ福岡・福岡国際センター・福岡国際会議場・福岡サンパレス・みずほPayPayドーム・ベスト電器スタジアムといった主要会場のイベント予定は、日々の動き方を大きく左右する大事な情報です。
              </p>
              <p>
                ところが、出庫前や休憩のたびに各会場の公式サイトを1つずつ開いて確認するのは意外と手間がかかります。「パッとスマホを開いた瞬間に、今日と今月の福岡のイベントが1画面で分かったら絶対に楽なのに」——そんな現場のちょっとした不便さから、自分用のツールとして開発をスタートしました。
              </p>
              <div className="rounded-2xl bg-amber-50/80 border border-amber-200/80 p-4 text-sm text-amber-950 flex items-start gap-3">
                <span className="text-xl leading-none mt-0.5" aria-hidden="true">
                  🚕
                </span>
                <p>
                  せっかく毎日自動で集まる仕組みを作ったのだから、同じ福岡の街を走る同業ドライバーさんや、イベントにお出かけされる方にも自由に使ってもらいたいと考え、無料で一般公開しています。
                </p>
              </div>
            </div>
          </section>
        </RevealSection>

        {/* 2. こだわり①：UX面 */}
        <RevealSection delayMs={60}>
          <section className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-sky-100 text-sky-800 font-extrabold text-sm">
                02
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                こだわり①：UX面（現場でストレスゼロの使いやすさ）
              </h2>
            </div>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              ドライバーがスマホを見るのは、出庫前の数秒や休憩中のほんのひととき。だからこそ「派手さ」よりも、<strong>開いた瞬間の軽さ・迷わなさ・安心感</strong>を最優先に設計しています。
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {UX_CARDS.map((card) => (
                <div
                  key={card.title}
                  className={`group rounded-3xl bg-gradient-to-br ${card.gradient} border ${card.border} p-5 sm:p-6 shadow-2xs hover:shadow-md hover:-translate-y-1 transition-all duration-200 flex flex-col justify-between`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="text-3xl leading-none" aria-hidden="true">
                        {card.emoji}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold tracking-wider px-2.5 py-1 rounded-full ${card.tagClass}`}
                      >
                        {card.tag}
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-2">
                      {card.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {card.description}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-200/60">
                    <Link
                      href={card.href}
                      className="inline-flex items-center text-xs sm:text-sm font-bold text-sky-700 hover:text-sky-900 group-hover:translate-x-0.5 transition-transform"
                    >
                      {card.linkLabel}
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </RevealSection>

        {/* 3. こだわり②：情報の正確性 ＋ インタラクティブ組織図 */}
        <RevealSection delayMs={60}>
          <section className="space-y-5">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 font-extrabold text-sm">
                03
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                こだわり②：情報の正確性（人 × 複数AIの運営体制）
              </h2>
            </div>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              単純に会場サイトを自動取得するだけでは、「開始時刻が未掲載のまま」「急な変更に気づきにくい」といった課題が残ります。そこで本サイトでは、<strong>運営者（人間）＋ Gemini（開発・保守）＋ 自動収集エンジン ＋ ChatGPT（監査と審査の2役）</strong>による多層チェック体制を組んでいます。
            </p>

            {/* メイン目玉：インタラクティブ組織図 */}
            <InteractiveOrgChart />

            {/* 正確性を守る3原則 */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {ACCURACY_PILLARS.map((pillar) => (
                <div
                  key={pillar.title}
                  className="rounded-2xl bg-white border border-slate-200/90 p-4 sm:p-5 shadow-2xs"
                >
                  <span className="text-2xl block mb-2" aria-hidden="true">
                    {pillar.emoji}
                  </span>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 mb-1.5">
                    {pillar.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {pillar.body}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </RevealSection>

        {/* 4. 今後の展望 */}
        <RevealSection delayMs={60}>
          <section className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-violet-100 text-violet-800 font-extrabold text-sm">
                04
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                今後の展望
              </h2>
            </div>

            <div className="space-y-3.5">
              {ROADMAP_ITEMS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-2xs hover:shadow-sm transition-shadow flex items-start gap-4"
                >
                  <div className="shrink-0 w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center text-2xl">
                    {item.emoji}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span
                        className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${item.color}`}
                      >
                        {item.step}
                      </span>
                      <h3 className="text-base font-bold text-slate-900">
                        {item.title}
                      </h3>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {item.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </RevealSection>

        {/* 5. 締め ＋ 運営者情報プロフィール */}
        <RevealSection delayMs={60}>
          <section className="space-y-6">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-rose-100 text-rose-800 font-extrabold text-sm">
                05
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                最後に・運営者情報
              </h2>
            </div>

            <div className="rounded-3xl bg-gradient-to-br from-white via-sky-50/40 to-amber-50/40 border border-slate-200/90 shadow-sm p-6 sm:p-8 space-y-6">
              <div className="space-y-3 text-sm sm:text-base text-slate-700 leading-relaxed">
                <p>
                  いつも「福岡イベントカレンダー」をご利用いただき、本当にありがとうございます。自分が現場を離れてサイトを触れない時期にも、システムが毎日動き続けて福岡のドライバーの皆さまに役立ってくれたことは、運営を続ける何よりの原動力になっています。
                </p>
                <p>
                  これからも現役ドライバーの目線を忘れず、AIチームと一緒にぼちぼち改善・改良を続けていきます。「この機能があると助かる」「ここが見づらい」などお気づきの点があれば、ぜひお気軽にお問い合わせください！
                </p>
              </div>

              {/* 運営者情報テーブル */}
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white/90 rounded-2xl border border-slate-200/80 p-4 sm:p-5 text-sm">
                <div>
                  <dt className="text-xs font-bold text-slate-500">サイト名</dt>
                  <dd className="font-semibold text-slate-900 mt-0.5">
                    福岡イベントカレンダー
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-bold text-slate-500">運営・開発者</dt>
                  <dd className="font-semibold text-slate-900 mt-0.5">
                    YOSHITATSU NAKAHARA（福岡の現役タクシードライバー）
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-bold text-slate-500">対応エリア</dt>
                  <dd className="font-semibold text-slate-900 mt-0.5">
                    福岡市内 主要7会場（8系統）
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-bold text-slate-500">お問い合わせ・ポリシー</dt>
                  <dd className="mt-0.5 flex flex-wrap gap-3 text-sky-700 font-semibold">
                    <Link href="/contact" className="hover:underline">
                      お問い合わせフォーム
                    </Link>
                    <Link href="/privacy-policy" className="hover:underline">
                      プライバシーポリシー
                    </Link>
                  </dd>
                </div>
                <div className="sm:col-span-2 pt-2 border-t border-slate-100">
                  <dt className="text-xs font-bold text-slate-500 mb-2">
                    現在の主な使用技術・AI体制
                  </dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {TECH_STACK.map((tech) => (
                      <span
                        key={tech}
                        className="text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200/80 px-2.5 py-1 rounded-full"
                      >
                        {tech}
                      </span>
                    ))}
                  </dd>
                </div>
              </dl>

              {/* CTA ボタン群 */}
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Link
                  href="/portal"
                  className="inline-flex items-center justify-center gap-1.5 bg-sky-500 hover:bg-sky-600 text-white font-bold px-5 py-2.5 rounded-xl shadow-sm transition-colors text-sm"
                >
                  📅 今日のイベントを見る
                </Link>
                <Link
                  href="/"
                  className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 text-slate-800 font-bold px-5 py-2.5 rounded-xl border border-slate-300 shadow-2xs transition-colors text-sm"
                >
                  🗓️ 月間カレンダーへ
                </Link>
                <Link
                  href="/contact"
                  className="inline-flex items-center justify-center gap-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold px-5 py-2.5 rounded-xl border border-amber-300 transition-colors text-sm"
                >
                  ✉️ お問い合わせ・ご要望
                </Link>
              </div>
            </div>
          </section>
        </RevealSection>

        <AppFooter />
      </main>
    </div>
  );
}
