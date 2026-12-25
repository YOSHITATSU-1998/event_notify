export type EventCorrectionsEnv = Record<string, string | undefined>;

export const EVENT_CORRECTIONS_MAX_BODY_BYTES = 8192;
export const EVENT_CORRECTIONS_TARGET_WINDOW_DAYS = 60;
export const EVENT_CORRECTIONS_DEFAULT_DAILY_LIMIT = 10;
export const EVENT_CORRECTIONS_PENDING_LIMIT = 50;
export const EVENT_CORRECTIONS_ADMIN_LIST_LIMIT = 200;

/**
 * Stage A（シャドー運用）中フラグ。
 * 公開サイト（カレンダー・ポータル・/api/events）が既存 events を参照している間は true。
 * Stage B で events_view へ切り替える際に false へ変更する。
 */
export const EVENT_CORRECTIONS_IS_SHADOW_MODE = true;

/**
 * AI用API 4本（audit-target / request / pending / review）の有効フラグ。
 * 未設定または "true" 以外はすべて 404 で停止する。
 * 管理画面用スイッチ（isCorrectionsAdminEnabled）とは独立させ、サーバー実行時に評価する。
 */
export function isCorrectionsAiEnabled(
  env: EventCorrectionsEnv = process.env
): boolean {
  return env.EVENT_CORRECTIONS_AI_ENABLED?.trim() === 'true';
}

/**
 * 管理者画面（/admin/corrections）および管理者APIの有効フラグ。
 * AI機能停止中も true を維持することで、管理者は状況確認と承認取消を行える。
 */
export function isCorrectionsAdminEnabled(
  env: EventCorrectionsEnv = process.env
): boolean {
  return env.EVENT_CORRECTIONS_ADMIN_ENABLED?.trim() === 'true';
}

export function getAuditorToken(
  env: EventCorrectionsEnv = process.env
): string | null {
  const value = env.EVENT_CORRECTIONS_TOKEN_AUDITOR?.trim();
  return value && value.length > 0 ? value : null;
}

export function getReviewerToken(
  env: EventCorrectionsEnv = process.env
): string | null {
  const value = env.EVENT_CORRECTIONS_TOKEN_REVIEWER?.trim();
  return value && value.length > 0 ? value : null;
}

export function getAdminPassword(
  env: EventCorrectionsEnv = process.env
): string | null {
  const value = env.ADMIN_PASSWORD;
  return value && value.length > 0 ? value : null;
}

export function getAdminSessionSecret(
  env: EventCorrectionsEnv = process.env
): string | null {
  const value = env.EVENT_CORRECTIONS_ADMIN_SESSION_SECRET?.trim();
  return value && value.length >= 16 ? value : null;
}

/**
 * 1日あたりの新規訂正依頼登録上限（JST日次・暴走抑制目的の概算上限）。
 * 未設定または不正値の場合は既定値 10 を返す。
 */
export function getDailyRequestLimit(
  env: EventCorrectionsEnv = process.env
): number {
  const raw = env.EVENT_CORRECTIONS_DAILY_LIMIT?.trim();
  if (!raw) {
    return EVENT_CORRECTIONS_DEFAULT_DAILY_LIMIT;
  }

  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 1000) {
    return EVENT_CORRECTIONS_DEFAULT_DAILY_LIMIT;
  }

  return parsed;
}

export function getSupabaseServerConfig(
  env: EventCorrectionsEnv = process.env
): { url: string; serviceRoleKey: string } | null {
  const url = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL)?.trim();
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceRoleKey) {
    return null;
  }

  return { url, serviceRoleKey };
}
