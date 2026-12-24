import type { AiPostTestSender } from './types';

export type AiPostTestEnv = Record<string, string | undefined>;

export const AI_POST_TEST_MAX_BODY_BYTES = 4096;
export const AI_POST_TEST_MAX_RECEIPTS = 50;

/**
 * 試験機能が有効かどうかを返す。
 * 初期状態（未設定）および "true" 以外はすべて無効とする。
 * 環境変数変更後の再ビルド反映をトリガーするため設定読み取りはサーバー実行時に評価する。
 */
export function isAiPostTestEnabled(env: AiPostTestEnv = process.env): boolean {
  return env.AI_POST_TEST_ENABLED?.trim() === 'true';
}

/**
 * 試験用トークンの有効期限（epoch ms）を返す。
 * 未設定または不正な日時文字列の場合は null（失効扱い）。
 */
export function getAiPostTestExpiresAtMs(
  env: AiPostTestEnv = process.env
): number | null {
  const raw = env.AI_POST_TEST_EXPIRES_AT?.trim();
  if (!raw) {
    return null;
  }

  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) {
    return null;
  }

  return parsed;
}

/**
 * 送信元ごとの試験用トークン定義を環境変数から取得する。
 * 未設定・空文字の送信元は除外される。
 */
export function getConfiguredSenderTokens(
  env: AiPostTestEnv = process.env
): Partial<Record<AiPostTestSender, string>> {
  const result: Partial<Record<AiPostTestSender, string>> = {};

  const entries: Array<[AiPostTestSender, string | undefined]> = [
    ['control', env.AI_POST_TEST_TOKEN_CONTROL],
    ['gpt', env.AI_POST_TEST_TOKEN_GPT],
    ['gemini', env.AI_POST_TEST_TOKEN_GEMINI],
  ];

  for (const [sender, value] of entries) {
    const trimmed = value?.trim();
    if (trimmed) {
      result[sender] = trimmed;
    }
  }

  return result;
}

export function getAdminPassword(env: AiPostTestEnv = process.env): string | null {
  const value = env.ADMIN_PASSWORD;
  return value && value.length > 0 ? value : null;
}

export function getAdminSessionSecret(
  env: AiPostTestEnv = process.env
): string | null {
  const value = env.AI_POST_TEST_SESSION_SECRET?.trim();
  return value && value.length >= 16 ? value : null;
}

export function getSupabaseServerConfig(
  env: AiPostTestEnv = process.env
): { url: string; serviceRoleKey: string } | null {
  const url = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL)?.trim();
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceRoleKey) {
    return null;
  }

  return { url, serviceRoleKey };
}
