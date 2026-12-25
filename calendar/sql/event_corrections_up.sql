-- 福岡イベント自動通知システム Ver.4.15（Phase 1）
-- 自動イベント補正機構 作成SQL（テーブル・制約・インデックス・RLS・VIEW）
-- 注意:
--   - 既存の public.events テーブルへの変更・外部キー・トリガーは一切含みません。
--   - Supabase SQL Editor での実行前に必ず全文レビューを実施してください。

CREATE TABLE IF NOT EXISTS public.event_corrections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  data_hash text NOT NULL,
  snapshot_date date NOT NULL,
  snapshot_venue text NOT NULL,
  snapshot_title text NOT NULL,
  original_time time NULL,
  corrected_time time NOT NULL,
  reason text NOT NULL,
  source_url text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  requested_by text NOT NULL DEFAULT 'gpt_auditor',
  review_comment text NULL,
  reviewed_by text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz NULL,
  revoked_at timestamptz NULL,
  revoked_by text NULL,

  CONSTRAINT chk_event_corrections_status
    CHECK (status IN ('pending', 'approved', 'rejected', 'revoked')),
  CONSTRAINT chk_event_corrections_time_changed
    CHECK (original_time IS DISTINCT FROM corrected_time),
  CONSTRAINT chk_event_corrections_reason_len
    CHECK (char_length(trim(reason)) BETWEEN 1 AND 500),
  CONSTRAINT chk_event_corrections_source_url
    CHECK (source_url ~ '^https://' AND char_length(source_url) <= 1000),
  CONSTRAINT chk_event_corrections_review_comment_len
    CHECK (review_comment IS NULL OR char_length(trim(review_comment)) BETWEEN 1 AND 500)
);

-- アクティブ状態（pending / approved / revoked）を data_hash 単位で1本に一意化
-- これにより以下をDBレベルで同時保証する:
--   1. 未審査(pending)の重複登録防止
--   2. 承認済み(approved)と未審査(pending)の同時存在防止
--   3. 承認済み(approved)の1:1保証（events_view の行増殖防止）
--   4. 管理者取消(revoked)後のAIによる再申請・復活防止
CREATE UNIQUE INDEX IF NOT EXISTS uq_event_corrections_active
  ON public.event_corrections (data_hash)
  WHERE status IN ('pending', 'approved', 'revoked');

-- 一覧・フィルタ・照合用インデックス
CREATE INDEX IF NOT EXISTS idx_event_corrections_status_created
  ON public.event_corrections (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_event_corrections_status_date
  ON public.event_corrections (status, snapshot_date ASC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_event_corrections_data_hash
  ON public.event_corrections (data_hash);

CREATE INDEX IF NOT EXISTS idx_event_corrections_created_at
  ON public.event_corrections (created_at DESC);

-- RLSを有効化し、anon / authenticated の書き込み・内部列参照を完全に遮断
ALTER TABLE public.event_corrections ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.event_corrections FROM PUBLIC;
REVOKE ALL ON TABLE public.event_corrections FROM anon;
REVOKE ALL ON TABLE public.event_corrections FROM authenticated;

-- VIEW合成に必要な最小5列のみ SELECT 許可（reason / review_comment / source_url 等は非公開）
GRANT SELECT (id, data_hash, original_time, corrected_time, status)
  ON public.event_corrections TO anon, authenticated;

-- approved 行のみ参照許可する RLS ポリシー
DROP POLICY IF EXISTS "anon_select_approved_corrections_only" ON public.event_corrections;
CREATE POLICY "anon_select_approved_corrections_only"
  ON public.event_corrections
  FOR SELECT
  TO anon, authenticated
  USING (status = 'approved');

-- 既存 public.events と完全互換の仮想テーブル（VIEW）
-- 原本が auto かつ approved かつ変更前時刻が一致する場合のみ補正時刻を適用する
CREATE OR REPLACE VIEW public.events_view
WITH (security_invoker = true) AS
SELECT
  e.id,
  e.date,
  CASE
    WHEN e.event_type = 'auto'
     AND c.id IS NOT NULL
     AND c.original_time IS NOT DISTINCT FROM e.time
    THEN c.corrected_time
    ELSE e.time
  END AS time,
  e.title,
  e.venue,
  e.source_url,
  e.data_hash,
  e.event_type,
  e.extracted_at,
  e.created_at,
  e.notes
FROM public.events e
LEFT JOIN public.event_corrections c
  ON c.data_hash = e.data_hash
 AND c.status = 'approved';

GRANT SELECT ON public.events_view TO anon, authenticated;
