-- 福岡イベント自動通知システム Ver.4.15（Phase 1）
-- 自動イベント補正機構 撤去SQL
-- 注意:
--   - フロントエンドが public.events_view を参照していない状態（public.events 参照）であることを確認してから実行してください。
--   - 既存の public.events テーブルには一切影響しません。

DROP VIEW IF EXISTS public.events_view;
DROP TABLE IF EXISTS public.event_corrections;
