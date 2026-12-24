import crypto from 'node:crypto';
import {
  type AiPostTestEnv,
  getAiPostTestExpiresAtMs,
  getConfiguredSenderTokens,
} from './config';
import type { AiPostTestSender } from './types';

export type BearerAuthResult =
  | { ok: true; sender: AiPostTestSender }
  | { ok: false; status: 401; error: 'unauthorized' | 'token_expired' };

function sha256Digest(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

/**
 * 長さリークを防ぎつつ2つの文字列を定数時間比較する。
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const hashA = sha256Digest(a);
  const hashB = sha256Digest(b);
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Authorization ヘッダから Bearer トークンを抽出する。
 */
export function extractBearerToken(authorizationHeader: string | null): string | null {
  if (!authorizationHeader) {
    return null;
  }

  const match = authorizationHeader.match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    return null;
  }

  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

/**
 * Bearer トークンと有効期限を検証し、トークンに紐づく sender を特定する。
 * 運用ミスで複数の sender に同一トークンが設定されていた場合は fail-closed で拒否する。
 */
export function verifyBearerToken(
  authorizationHeader: string | null,
  env: AiPostTestEnv = process.env,
  nowMs: number = Date.now()
): BearerAuthResult {
  const token = extractBearerToken(authorizationHeader);
  if (!token) {
    return { ok: false, status: 401, error: 'unauthorized' };
  }

  const expiresAtMs = getAiPostTestExpiresAtMs(env);
  if (expiresAtMs === null || nowMs > expiresAtMs) {
    return { ok: false, status: 401, error: 'token_expired' };
  }

  const configuredTokens = getConfiguredSenderTokens(env);
  const matchedSenders: AiPostTestSender[] = [];

  for (const [sender, expectedToken] of Object.entries(configuredTokens) as Array<
    [AiPostTestSender, string]
  >) {
    if (constantTimeEqual(token, expectedToken)) {
      matchedSenders.push(sender);
    }
  }

  if (matchedSenders.length !== 1) {
    return { ok: false, status: 401, error: 'unauthorized' };
  }

  return { ok: true, sender: matchedSenders[0] };
}
