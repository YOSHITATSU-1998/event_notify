-- AI通信試験モニター（Phase 1 事前試験）専用テーブル作成SQL
-- 対象テーブル: public.ai_post_test_receipts
-- 注意: 既存テーブルへの外部キー・トリガー・更新処理は一切含みません。

CREATE TABLE IF NOT EXISTS public.ai_post_test_receipts (
  test_id text PRIMARY KEY,
  received_at timestamptz NOT NULL DEFAULT now(),
  payload jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_post_test_receipts_received_at
  ON public.ai_post_test_receipts (received_at DESC);

-- RLSを有効化し、匿名・一般利用者（anon / authenticated）の直接読み書きを一切許可しない
ALTER TABLE public.ai_post_test_receipts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ai_post_test_receipts FROM PUBLIC;
REVOKE ALL ON TABLE public.ai_post_test_receipts FROM anon;
REVOKE ALL ON TABLE public.ai_post_test_receipts FROM authenticated;
