'use client';

import { useState } from 'react';

type RoleId = 'owner' | 'gemini' | 'collector' | 'gpt_auditor' | 'gpt_reviewer';

type OrgRole = {
  id: RoleId;
  badge: string;
  emoji: string;
  name: string;
  subtitle: string;
  accentBg: string;
  accentBorder: string;
  accentRing: string;
  accentText: string;
  chipBg: string;
  mission: string;
  canDo: string[];
  cannotDo: string[];
  note: string;
};

const ORG_ROLES: Record<RoleId, OrgRole> = {
  owner: {
    id: 'owner',
    badge: 'CEO / 最終監督',
    emoji: '🚕',
    name: 'ヨッシー（運営者）',
    subtitle: '福岡の現役タクシードライバー',
    accentBg: 'from-amber-50 to-yellow-50',
    accentBorder: 'border-amber-300',
    accentRing: 'ring-amber-400',
    accentText: 'text-amber-800',
    chipBg: 'bg-amber-100 text-amber-900',
    mission:
      '現場のリアルな課題をもとに企画・最終決裁を行い、AIたちの仕事を監督する司令塔。',
    canDo: [
      '機能方針・UX設計の最終決定（現場目線のGOサイン）',
      'AIが承認した時刻補正の「取り消し（最終ブレーキ）」',
      '手動イベント登録・運営お知らせ発信・ぼちぼち日記の執筆',
    ],
    cannotDo: [
      '「現場で使いにくい過剰機能」を妥協してそのまま出すこと',
    ],
    note: 'AIに任せっぱなしにせず、最後は必ず人間が止められる安全設計を徹底しています。',
  },
  gemini: {
    id: 'gemini',
    badge: 'CTO / 開発・保守',
    emoji: '🛠️',
    name: 'Gemini',
    subtitle: '設計レビュー・実装・高速化担当',
    accentBg: 'from-sky-50 to-blue-50',
    accentBorder: 'border-sky-300',
    accentRing: 'ring-sky-400',
    accentText: 'text-sky-800',
    chipBg: 'bg-sky-100 text-sky-900',
    mission:
      'Next.js・Supabase・Vercel を使った設計・実装・テスト・パフォーマンス最適化を担当。',
    canDo: [
      'フロントエンド・API・キャッシュ設計の実装とリファクタリング',
      '型チェック・自動テスト・ビルド検証による品質担保',
      '別AI（ChatGPT）との相互設計レビューで抜け漏れを事前防止',
    ],
    cannotDo: [
      '運営者のGOサインなしでの勝手なコード変更・本番反映',
      '過度なお世辞（プロジェクトの鉄則で禁止されています）',
    ],
    note: '「速くて軽くて壊れにくい」を合言葉に、日々の改善をコツコツ実装しています。',
  },
  collector: {
    id: 'collector',
    badge: '毎日自動巡回',
    emoji: '🤖',
    name: '自動収集エンジン',
    subtitle: '福岡主要7会場（8系統）の公式情報取得',
    accentBg: 'from-emerald-50 to-teal-50',
    accentBorder: 'border-emerald-300',
    accentRing: 'ring-emerald-400',
    accentText: 'text-emerald-800',
    chipBg: 'bg-emerald-100 text-emerald-900',
    mission:
      'マリンメッセ・国際センター・会議場・サンパレス・PayPayドーム・ベススタの公式情報を毎日自動で取得・更新。',
    canDo: [
      '7会場（8系統）の最新スケジュールを毎日自動で収集・正規化',
      '過去日の確定データや手動登録イベントを保護しながら未来分を更新',
      '取得異常や0件検知時に運営者へアラート通知を送信',
    ],
    cannotDo: [
      '公式サイトに載っていない開始時刻を勝手に推測して埋めること',
      '過去のイベント記録や手動登録データを上書き削除すること',
    ],
    note: '休職中で運営者が一切触れない期間も、1日も止まらず福岡の情報を届け続けました。',
  },
  gpt_auditor: {
    id: 'gpt_auditor',
    badge: 'AI監査課（試験運用中）',
    emoji: '🕵️',
    name: 'ChatGPT①（監査担当）',
    subtitle: '公式情報の突合・訂正申請のみ',
    accentBg: 'from-violet-50 to-purple-50',
    accentBorder: 'border-violet-300',
    accentRing: 'ring-violet-400',
    accentText: 'text-violet-800',
    chipBg: 'bg-violet-100 text-violet-900',
    mission:
      '自動収集したデータと公式発表・主催者ページを照合し、開始時刻の抜けや誤りを見つけて「訂正申請」を出す専門担当。',
    canDo: [
      '8系統の公式情報と掲載データを突き合わせた差異チェック',
      '根拠URL付きの時刻補正リクエストを「未審査」として起票',
      '1日あたりの申請上限内で安全に訂正候補を提案',
    ],
    cannotDo: [
      '自分で申請した内容をそのまま承認・公開反映すること',
      '原本のイベントデータを直接書き換えること',
    ],
    note: '現在はシャドー運用で精度を検証中。承認権限を持たせないことで暴走を防ぎます。',
  },
  gpt_reviewer: {
    id: 'gpt_reviewer',
    badge: 'AI審査課（試験運用中）',
    emoji: '⚖️',
    name: 'ChatGPT②（審査担当）',
    subtitle: '独立再調査・承認／却下のみ',
    accentBg: 'from-rose-50 to-orange-50',
    accentBorder: 'border-rose-300',
    accentRing: 'ring-rose-400',
    accentText: 'text-rose-800',
    chipBg: 'bg-rose-100 text-rose-900',
    mission:
      '監査担当の申請を鵜呑みにせず、独立して公式情報を再調査し、一致が確認できたものだけを承認するチェック担当。',
    canDo: [
      '公式ページ本文をゼロから独立調査して開始時刻を検証',
      '根拠が確定した申請のみを承認、誤りや開場時刻の取り違えは却下',
      '判断根拠が不十分な場合は推測せず保留（未審査維持）',
    ],
    cannotDo: [
      '新規の訂正申請を自分で作ること・申請時刻を書き換えること',
      '運営者が一度取り消した補正を勝手に復活させること',
    ],
    note: '「申請するAI」と「審査するAI」を完全に分けることで、思い込みミスを二重に防ぎます。',
  },
};

function RoleNodeButton({
  role,
  selected,
  onSelect,
}: {
  role: OrgRole;
  selected: boolean;
  onSelect: (id: RoleId) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(role.id)}
      aria-pressed={selected}
      className={`group w-full text-left rounded-2xl border-2 p-4 bg-gradient-to-br ${role.accentBg} transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 ${role.accentRing} ${
        selected
          ? `${role.accentBorder} ring-2 ${role.accentRing} shadow-md -translate-y-0.5`
          : 'border-slate-200/90 hover:border-slate-300 hover:-translate-y-0.5 hover:shadow-sm'
      }`}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <span
          className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full ${role.chipBg}`}
        >
          {role.badge}
        </span>
        <span
          className={`text-[11px] font-semibold transition-colors ${
            selected ? role.accentText : 'text-slate-400 group-hover:text-slate-600'
          }`}
        >
          {selected ? '詳細を表示中 ●' : 'タップで詳細 →'}
        </span>
      </div>
      <div className="flex items-center gap-2.5">
        <span className="text-2xl leading-none" aria-hidden="true">
          {role.emoji}
        </span>
        <div>
          <p className="font-bold text-slate-900 text-sm sm:text-base leading-snug">
            {role.name}
          </p>
          <p className="text-xs text-slate-600 mt-0.5">{role.subtitle}</p>
        </div>
      </div>
    </button>
  );
}

function VerticalFlowConnector({
  label,
  color = '#38bdf8',
}: {
  label: string;
  color?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-1 select-none" aria-hidden="true">
      <svg width="24" height="32" viewBox="0 0 24 32" className="overflow-visible">
        <line
          x1="12"
          y1="0"
          x2="12"
          y2="25"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
          className="about-flow-line"
        />
        <polygon points="12,31 7,23 17,23" fill={color} />
      </svg>
      <span className="text-[11px] font-semibold text-slate-500 bg-white/90 px-2.5 py-0.5 rounded-full border border-slate-200 -mt-1 shadow-2xs">
        {label}
      </span>
    </div>
  );
}

export function InteractiveOrgChart() {
  const [selectedId, setSelectedId] = useState<RoleId>('owner');
  const activeRole = ORG_ROLES[selectedId];

  return (
    <div className="rounded-3xl bg-white border border-slate-200/90 shadow-sm p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-sky-600">
            Interactive Organization Map
          </p>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
            イベカレ運営体制図（タップで各担当の役割を表示）
          </h3>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full">
          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
          AI時刻補正は現在テスト運用中
        </span>
      </div>

      {/* 第1層：運営者 */}
      <div className="max-w-md mx-auto">
        <RoleNodeButton
          role={ORG_ROLES.owner}
          selected={selectedId === 'owner'}
          onSelect={setSelectedId}
        />
      </div>

      <VerticalFlowConnector label="方針決定・最終監督・取消権" color="#f59e0b" />

      {/* 第2層：開発・自動収集 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
        <RoleNodeButton
          role={ORG_ROLES.gemini}
          selected={selectedId === 'gemini'}
          onSelect={setSelectedId}
        />
        <RoleNodeButton
          role={ORG_ROLES.collector}
          selected={selectedId === 'collector'}
          onSelect={setSelectedId}
        />
      </div>

      <VerticalFlowConnector label="公式7会場（8系統）データ × AI二重チェック" color="#10b981" />

      {/* 第3層：ChatGPT① → ChatGPT② */}
      <div className="rounded-2xl bg-slate-50/90 border border-dashed border-slate-300 p-3 sm:p-4">
        <p className="text-[11px] font-bold text-slate-600 mb-3 text-center">
          🔒 権限分離ゾーン：申請AIと審査AIを分け、原本データには直接触らせない安全構造
        </p>
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-3">
          <RoleNodeButton
            role={ORG_ROLES.gpt_auditor}
            selected={selectedId === 'gpt_auditor'}
            onSelect={setSelectedId}
          />

          {/* PC用 横フロー矢印 / スマホ用 縦フロー矢印 */}
          <div className="hidden md:flex flex-col items-center px-1" aria-hidden="true">
            <svg width="46" height="20" viewBox="0 0 46 20">
              <line
                x1="0"
                y1="10"
                x2="38"
                y2="10"
                stroke="#8b5cf6"
                strokeWidth="2.5"
                strokeLinecap="round"
                className="about-flow-line"
              />
              <polygon points="45,10 36,5 36,15" fill="#8b5cf6" />
            </svg>
            <span className="text-[10px] font-bold text-violet-700 mt-0.5">
              独立審査へ
            </span>
          </div>
          <div className="md:hidden">
            <VerticalFlowConnector label="独立審査へ（申請理由を伏せて再調査）" color="#8b5cf6" />
          </div>

          <RoleNodeButton
            role={ORG_ROLES.gpt_reviewer}
            selected={selectedId === 'gpt_reviewer'}
            onSelect={setSelectedId}
          />
        </div>
      </div>

      {/* 選択中ノードの詳細ポップアップパネル */}
      <div
        key={activeRole.id}
        className={`about-pop-in mt-5 rounded-2xl border-2 ${activeRole.accentBorder} bg-gradient-to-br ${activeRole.accentBg} p-4 sm:p-5`}
        role="region"
        aria-live="polite"
        aria-label={`${activeRole.name}の詳細`}
      >
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className="text-2xl" aria-hidden="true">
            {activeRole.emoji}
          </span>
          <h4 className="text-base sm:text-lg font-bold text-slate-900">
            {activeRole.name}
          </h4>
          <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${activeRole.chipBg}`}>
            {activeRole.badge}
          </span>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed mb-4">
          {activeRole.mission}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="bg-white/90 rounded-xl p-3.5 border border-slate-200/80">
            <p className="text-xs font-bold text-emerald-700 mb-2">
              ✅ 担当していること
            </p>
            <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700">
              {activeRole.canDo.map((item) => (
                <li key={item} className="flex items-start gap-1.5">
                  <span className="text-emerald-500 mt-0.5">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white/90 rounded-xl p-3.5 border border-slate-200/80">
            <p className="text-xs font-bold text-rose-700 mb-2">
              🚫 あえて禁止していること（安全ルール）
            </p>
            <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700">
              {activeRole.cannotDo.map((item) => (
                <li key={item} className="flex items-start gap-1.5">
                  <span className="text-rose-500 mt-0.5">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="mt-3 text-xs text-slate-600 bg-white/75 rounded-lg px-3 py-2 border border-slate-200/70">
          💡 {activeRole.note}
        </p>
      </div>
    </div>
  );
}
