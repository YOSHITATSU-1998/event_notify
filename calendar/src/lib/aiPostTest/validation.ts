import { AI_POST_TEST_MAX_BODY_BYTES } from './config';
import type {
  AiPostTestMode,
  AiPostTestPayload,
  AiPostTestSender,
} from './types';

const ALLOWED_KEYS = new Set(['test_id', 'sender', 'mode', 'message']);
const TEST_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_MESSAGE_CHARS = 500;

const ALLOWED_SENDER_MODE_PAIRS: Record<AiPostTestSender, readonly AiPostTestMode[]> = {
  control: ['manual'],
  gpt: ['manual', 'scheduled'],
  gemini: ['manual', 'scheduled'],
};

export type PayloadValidationResult =
  | { ok: true; payload: AiPostTestPayload }
  | { ok: false; status: 400 | 413 | 415; error: string };

/**
 * Content-Type が application/json であるかを厳密に検証する。
 */
export function isJsonContentType(contentTypeHeader: string | null): boolean {
  if (!contentTypeHeader) {
    return false;
  }

  const mediaType = contentTypeHeader.split(';')[0]?.trim().toLowerCase();
  return mediaType === 'application/json';
}

/**
 * ストリームから最大 maxBytes まで読み取り、超過時は超過フラグを返す。
 * Content-Length ヘッダの偽装・欠落時にも上限を確実に強制する。
 */
export async function readBoundedBodyBytes(
  request: Request,
  maxBytes: number = AI_POST_TEST_MAX_BODY_BYTES
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; status: 413; error: string }> {
  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader !== null) {
    const parsedLength = Number(contentLengthHeader.trim());
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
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

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAllowedSender(value: string): value is AiPostTestSender {
  return Object.prototype.hasOwnProperty.call(ALLOWED_SENDER_MODE_PAIRS, value);
}

function isAllowedSenderModePair(
  sender: AiPostTestSender,
  mode: string
): mode is AiPostTestMode {
  return (ALLOWED_SENDER_MODE_PAIRS[sender] as readonly string[]).includes(mode);
}

/**
 * 受信JSON本文（バイト列）をデコード・パースし、仕様書の4項目ルールを厳密に検証する。
 */
export function parseAndValidatePayloadBytes(
  bytes: Uint8Array
): PayloadValidationResult {
  if (bytes.byteLength > AI_POST_TEST_MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: 'payload_too_large' };
  }

  if (bytes.byteLength === 0) {
    return { ok: false, status: 400, error: 'invalid_json' };
  }

  let rawText: string;
  try {
    rawText = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, status: 400, error: 'invalid_json' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, status: 400, error: 'invalid_json' };
  }

  return validateParsedPayload(parsed);
}

export function validateParsedPayload(parsed: unknown): PayloadValidationResult {
  if (!isPlainObject(parsed)) {
    return { ok: false, status: 400, error: 'invalid_json' };
  }

  const keys = Object.keys(parsed);
  for (const key of keys) {
    if (!ALLOWED_KEYS.has(key)) {
      return { ok: false, status: 400, error: 'unexpected_fields' };
    }
  }

  if (keys.length !== ALLOWED_KEYS.size) {
    return { ok: false, status: 400, error: 'missing_fields' };
  }

  const { test_id, sender, mode, message } = parsed;

  if (
    typeof test_id !== 'string' ||
    typeof sender !== 'string' ||
    typeof mode !== 'string' ||
    typeof message !== 'string'
  ) {
    return { ok: false, status: 400, error: 'invalid_field_type' };
  }

  if (!TEST_ID_PATTERN.test(test_id)) {
    return { ok: false, status: 400, error: 'invalid_test_id' };
  }

  if (!isAllowedSender(sender) || !isAllowedSenderModePair(sender, mode)) {
    return { ok: false, status: 400, error: 'invalid_sender_or_mode' };
  }

  if (message.includes('\0') || message.trim().length === 0) {
    return { ok: false, status: 400, error: 'invalid_message' };
  }

  const charCount = Array.from(message).length;
  if (charCount < 1 || charCount > MAX_MESSAGE_CHARS) {
    return { ok: false, status: 400, error: 'invalid_message' };
  }

  return {
    ok: true,
    payload: {
      test_id,
      sender,
      mode,
      message,
    },
  };
}
