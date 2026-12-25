import crypto from 'node:crypto';
import {
  type EventCorrectionsEnv,
  getAdminPassword,
  getAdminSessionSecret,
  getAuditorToken,
  getReviewerToken,
} from './config';
import type { AiCorrectionRole } from './types';

export const ADMIN_CORRECTIONS_COOKIE_NAME = 'event_corrections_admin_session';
export const ADMIN_CORRECTIONS_SESSION_TTL_SECONDS = 12 * 60 * 60; // 12時間

const SESSION_NAMESPACE = 'event_corrections_admin_v1';

function sha256Digest(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

export function constantTimeEqual(a: string, b: string): boolean {
  return crypto.timingSafeEqual(sha256Digest(a), sha256Digest(b));
}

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
 * 用途別 Bearer トークン（auditor / reviewer）を検証する。
 * 誤設定で両ロールに同一トークンが設定されている場合は fail-closed で拒否する。
 */
export function verifyAiBearerToken(
  authorizationHeader: string | null,
  requiredRole: AiCorrectionRole,
  env: EventCorrectionsEnv = process.env
): boolean {
  const token = extractBearerToken(authorizationHeader);
  if (!token) {
    return false;
  }

  const auditorToken = getAuditorToken(env);
  const reviewerToken = getReviewerToken(env);

  // 両ロールに同一トークンが誤設定されていた場合は権限分離違反のため全拒否
  if (auditorToken && reviewerToken && constantTimeEqual(auditorToken, reviewerToken)) {
    return false;
  }

  const expected = requiredRole === 'auditor' ? auditorToken : reviewerToken;
  if (!expected) {
    return false;
  }

  return constantTimeEqual(token, expected);
}

function signSession(secret: string, expiresAtSec: number): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${SESSION_NAMESPACE}:${expiresAtSec}`, 'utf8')
    .digest('base64url');
}

export function verifyAdminPassword(
  inputPassword: string,
  env: EventCorrectionsEnv = process.env
): { ok: true } | { ok: false; status: 401 | 503; error: string } {
  const configured = getAdminPassword(env);
  if (!configured) {
    return { ok: false, status: 503, error: 'auth_not_configured' };
  }

  if (!inputPassword || !constantTimeEqual(inputPassword, configured)) {
    return { ok: false, status: 401, error: 'invalid_credentials' };
  }

  return { ok: true };
}

export function createAdminSessionToken(
  env: EventCorrectionsEnv = process.env,
  nowMs: number = Date.now()
): string | null {
  const secret = getAdminSessionSecret(env);
  if (!secret) {
    return null;
  }

  const expiresAtSec =
    Math.floor(nowMs / 1000) + ADMIN_CORRECTIONS_SESSION_TTL_SECONDS;
  const sig = signSession(secret, expiresAtSec);
  return `${expiresAtSec}.${sig}`;
}

export function verifyAdminSessionToken(
  cookieValue: string | undefined | null,
  env: EventCorrectionsEnv = process.env,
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

  const expectedSig = signSession(secret, expiresAtSec);
  return constantTimeEqual(providedSig, expectedSig);
}

export function buildAdminSessionCookieOptions(
  env: EventCorrectionsEnv = process.env
) {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: env.NODE_ENV === 'production',
    path: '/',
    maxAge: ADMIN_CORRECTIONS_SESSION_TTL_SECONDS,
  };
}
