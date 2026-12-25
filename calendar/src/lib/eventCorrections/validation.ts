import { EVENT_CORRECTIONS_MAX_BODY_BYTES } from './config';
import type {
  AdminFilterStatus,
  AdminSortOrder,
  CorrectionRequestInput,
  CorrectionReviewInput,
} from './types';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_HHMM_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const SHA1_HASH_PATTERN = /^[a-f0-9]{40}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const REQUEST_ALLOWED_KEYS = new Set([
  'data_hash',
  'expected_original_time',
  'corrected_time',
  'reason',
  'source_url',
]);

const REVIEW_ALLOWED_KEYS = new Set(['id', 'decision', 'review_comment']);

const ADMIN_FILTER_STATUSES = new Set<AdminFilterStatus>([
  'all',
  'pending',
  'approved',
  'rejected',
  'revoked',
]);

const ADMIN_SORT_ORDERS = new Set<AdminSortOrder>(['created_desc', 'date_asc']);

export type ValidationOutcome<T> =
  | { ok: true; value: T }
  | { ok: false; status: 400 | 413; error: string };

export function isJsonContentType(header: string | null): boolean {
  if (!header) {
    return false;
  }
  const mediaType = header.split(';')[0]?.trim().toLowerCase();
  return mediaType === 'application/json';
}

export async function readBoundedBodyBytes(
  request: Request,
  maxBytes: number = EVENT_CORRECTIONS_MAX_BODY_BYTES
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; status: 413; error: string }> {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    const len = Number(contentLength.trim());
    if (Number.isFinite(len) && len > maxBytes) {
      return { ok: false, status: 413, error: 'payload_too_large' };
    }
  }

  if (!request.body) {
    return { ok: true, bytes: new Uint8Array(0) };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return { ok: false, status: 413, error: 'payload_too_large' };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return { ok: true, bytes: merged };
}

function parseJsonObjectFromBytes(
  bytes: Uint8Array
): ValidationOutcome<Record<string, unknown>> {
  if (bytes.byteLength > EVENT_CORRECTIONS_MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: 'payload_too_large' };
  }
  if (bytes.byteLength === 0) {
    return { ok: false, status: 400, error: 'invalid_json' };
  }

  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, status: 400, error: 'invalid_json' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, status: 400, error: 'invalid_json' };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, status: 400, error: 'invalid_json' };
  }

  return { ok: true, value: parsed as Record<string, unknown> };
}

export function validateDateQueryValues(dateValues: string[]): string | null {
  if (dateValues.length !== 1) {
    return null;
  }
  return validateDateString(dateValues[0]);
}

export function validateDateString(value: string): string | null {
  if (!DATE_PATTERN.test(value)) {
    return null;
  }
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() + 1 !== m ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return value;
}

export function isValidTimeHHMM(value: string): boolean {
  return TIME_HHMM_PATTERN.test(value);
}

export function isValidUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function isValidHttpsUrl(value: string): boolean {
  if (value.length < 9 || value.length > 1000 || value.includes('\0')) {
    return false;
  }
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname);
  } catch {
    return false;
  }
}

function isValidShortText(value: unknown, maxChars: number): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  if (value.includes('\0') || value.trim().length === 0) {
    return false;
  }
  const len = Array.from(value).length;
  return len >= 1 && len <= maxChars;
}

/**
 * POST /api/corrections/request の本文を厳密検証する。
 * expected_original_time のキー欠落は 400 missing_fields とし、明示的な null と厳密に区別する。
 */
export function parseCorrectionRequestBytes(
  bytes: Uint8Array
): ValidationOutcome<CorrectionRequestInput> {
  const jsonResult = parseJsonObjectFromBytes(bytes);
  if (!jsonResult.ok) {
    return jsonResult;
  }

  const obj = jsonResult.value;
  const keys = Object.keys(obj);
  for (const key of keys) {
    if (!REQUEST_ALLOWED_KEYS.has(key)) {
      return { ok: false, status: 400, error: 'unexpected_fields' };
    }
  }
  for (const requiredKey of REQUEST_ALLOWED_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(obj, requiredKey)) {
      return { ok: false, status: 400, error: 'missing_fields' };
    }
  }

  const { data_hash, expected_original_time, corrected_time, reason, source_url } =
    obj;

  if (typeof data_hash !== 'string' || !SHA1_HASH_PATTERN.test(data_hash)) {
    return { ok: false, status: 400, error: 'invalid_data_hash' };
  }

  let normalizedExpectedTime: string | null;
  if (expected_original_time === null) {
    normalizedExpectedTime = null;
  } else if (
    typeof expected_original_time === 'string' &&
    isValidTimeHHMM(expected_original_time)
  ) {
    normalizedExpectedTime = expected_original_time;
  } else {
    return { ok: false, status: 400, error: 'invalid_expected_original_time' };
  }

  if (typeof corrected_time !== 'string' || !isValidTimeHHMM(corrected_time)) {
    return { ok: false, status: 400, error: 'invalid_corrected_time' };
  }

  if (!isValidShortText(reason, 500)) {
    return { ok: false, status: 400, error: 'invalid_reason' };
  }

  if (typeof source_url !== 'string' || !isValidHttpsUrl(source_url)) {
    return { ok: false, status: 400, error: 'invalid_source_url' };
  }

  return {
    ok: true,
    value: {
      data_hash,
      expected_original_time: normalizedExpectedTime,
      corrected_time,
      reason: reason.trim(),
      source_url: source_url.trim(),
    },
  };
}

/**
 * POST /api/corrections/review の本文を厳密検証する。
 */
export function parseCorrectionReviewBytes(
  bytes: Uint8Array
): ValidationOutcome<CorrectionReviewInput> {
  const jsonResult = parseJsonObjectFromBytes(bytes);
  if (!jsonResult.ok) {
    return jsonResult;
  }

  const obj = jsonResult.value;
  const keys = Object.keys(obj);
  for (const key of keys) {
    if (!REVIEW_ALLOWED_KEYS.has(key)) {
      return { ok: false, status: 400, error: 'unexpected_fields' };
    }
  }
  for (const requiredKey of REVIEW_ALLOWED_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(obj, requiredKey)) {
      return { ok: false, status: 400, error: 'missing_fields' };
    }
  }

  const { id, decision, review_comment } = obj;

  if (typeof id !== 'string' || !isValidUuid(id)) {
    return { ok: false, status: 400, error: 'invalid_id' };
  }

  if (decision !== 'approved' && decision !== 'rejected') {
    return { ok: false, status: 400, error: 'invalid_decision' };
  }

  if (!isValidShortText(review_comment, 500)) {
    return { ok: false, status: 400, error: 'invalid_review_comment' };
  }

  return {
    ok: true,
    value: {
      id,
      decision,
      review_comment: review_comment.trim(),
    },
  };
}

export function parseAdminListParams(searchParams: URLSearchParams): {
  status: AdminFilterStatus;
  sort: AdminSortOrder;
} {
  const rawStatus = searchParams.get('status') ?? 'all';
  const rawSort = searchParams.get('sort') ?? 'created_desc';

  const status: AdminFilterStatus = ADMIN_FILTER_STATUSES.has(
    rawStatus as AdminFilterStatus
  )
    ? (rawStatus as AdminFilterStatus)
    : 'all';

  const sort: AdminSortOrder = ADMIN_SORT_ORDERS.has(rawSort as AdminSortOrder)
    ? (rawSort as AdminSortOrder)
    : 'created_desc';

  return { status, sort };
}
