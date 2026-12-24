import crypto from 'node:crypto';
import {
  type AiPostTestEnv,
  getAdminPassword,
  getAdminSessionSecret,
} from './config';
import { constantTimeEqual } from './tokenAuth';

export const ADMIN_SESSION_COOKIE_NAME = 'ai_post_test_admin_session';
export const ADMIN_SESSION_TTL_SECONDS = 12 * 60 * 60; // 12時間

const TOKEN_NAMESPACE = 'ai_post_test_admin_v1';

function signPayload(secret: string, expiresAtSec: number): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${TOKEN_NAMESPACE}:${expiresAtSec}`, 'utf8')
    .digest('base64url');
}

/**
 * 管理者パスワードを定数時間比較で検証する。
 */
export function verifyAdminPassword(
  inputPassword: string,
  env: AiPostTestEnv = process.env
): { ok: true } | { ok: false; status: 401 | 503; error: string } {
  const configuredPassword = getAdminPassword(env);
  if (!configuredPassword) {
    return { ok: false, status: 503, error: 'auth_not_configured' };
  }

  if (!inputPassword || !constantTimeEqual(inputPassword, configuredPassword)) {
    return { ok: false, status: 401, error: 'invalid_credentials' };
  }

  return { ok: true };
}

/**
 * サーバー側で検証可能な署名付き管理者セッショントークンを発行する。
 */
export function createAdminSessionToken(
  env: AiPostTestEnv = process.env,
  nowMs: number = Date.now()
): string | null {
  const secret = getAdminSessionSecret(env);
  if (!secret) {
    return null;
  }

  const expiresAtSec = Math.floor(nowMs / 1000) + ADMIN_SESSION_TTL_SECONDS;
  const signature = signPayload(secret, expiresAtSec);
  return `${expiresAtSec}.${signature}`;
}

/**
 * Cookie に格納された管理者セッショントークンの署名と有効期限を検証する。
 */
export function verifyAdminSessionToken(
  cookieValue: string | undefined | null,
  env: AiPostTestEnv = process.env,
  nowMs: number = Date.now()
): boolean {
  if (!cookieValue) {
    return false;
  }

  const secret = getAdminSessionSecret(env);
  if (!secret) {
    return false;
  }

  const parts = cookieValue.split('.');
  if (parts.length !== 2) {
    return false;
  }

  const [expStr, providedSig] = parts;
  if (!/^\d{10,13}$/.test(expStr) || !providedSig) {
    return false;
  }

  const expiresAtSec = Number(expStr);
  const nowSec = Math.floor(nowMs / 1000);
  if (!Number.isSafeInteger(expiresAtSec) || expiresAtSec <= nowSec) {
    return false;
  }

  const expectedSig = signPayload(secret, expiresAtSec);
  return constantTimeEqual(providedSig, expectedSig);
}

export function buildAdminSessionCookieOptions(env: AiPostTestEnv = process.env) {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: env.NODE_ENV === 'production',
    path: '/',
    maxAge: ADMIN_SESSION_TTL_SECONDS,
  };
}
