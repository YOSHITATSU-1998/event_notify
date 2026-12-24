import {
  AI_POST_TEST_MAX_RECEIPTS,
  type AiPostTestEnv,
  isAiPostTestEnabled,
} from './config';
import {
  fetchLatestAiPostTestReceipts,
  type FetchReceiptsResult,
  insertAiPostTestReceipt,
  type InsertReceiptResult,
} from './db';
import { formatJstDisplay, formatJstIso } from './format';
import { verifyAdminSessionToken } from './adminSession';
import { verifyBearerToken } from './tokenAuth';
import type { AiPostTestPayload, AiPostTestReceiptItem } from './types';
import {
  isJsonContentType,
  parseAndValidatePayloadBytes,
  readBoundedBodyBytes,
} from './validation';

const JSON_NO_STORE_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

export type ReceiveHandlerDeps = {
  env?: AiPostTestEnv;
  nowMs?: number;
  insertReceipt?: (
    payload: AiPostTestPayload,
    env: AiPostTestEnv
  ) => Promise<InsertReceiptResult>;
};

export type ReceiptsHandlerDeps = {
  env?: AiPostTestEnv;
  nowMs?: number;
  fetchReceipts?: (
    limit: number,
    env: AiPostTestEnv
  ) => Promise<FetchReceiptsResult>;
};

export function createJsonResponse(
  body: unknown,
  status: number,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...JSON_NO_STORE_HEADERS,
      ...extraHeaders,
    },
  });
}

export function handleReceiveDisallowedMethod(
  env: AiPostTestEnv = process.env
): Response {
  if (!isAiPostTestEnabled(env)) {
    return createJsonResponse({ status: 'error', error: 'not_found' }, 404);
  }

  return createJsonResponse(
    { status: 'error', error: 'method_not_allowed' },
    405,
    { Allow: 'POST' }
  );
}

/**
 * POST /api/test/receive の本体処理。
 */
export async function handleReceivePost(
  request: Request,
  deps: ReceiveHandlerDeps = {}
): Promise<Response> {
  const env = deps.env ?? process.env;
  const nowMs = deps.nowMs ?? Date.now();
  const insertReceipt = deps.insertReceipt ?? insertAiPostTestReceipt;

  if (!isAiPostTestEnabled(env)) {
    return createJsonResponse({ status: 'error', error: 'not_found' }, 404);
  }

  const authResult = verifyBearerToken(
    request.headers.get('authorization'),
    env,
    nowMs
  );
  if (!authResult.ok) {
    return createJsonResponse(
      { status: 'error', error: authResult.error },
      authResult.status
    );
  }

  if (!isJsonContentType(request.headers.get('content-type'))) {
    return createJsonResponse(
      { status: 'error', error: 'unsupported_media_type' },
      415
    );
  }

  const bodyResult = await readBoundedBodyBytes(request);
  if (!bodyResult.ok) {
    return createJsonResponse(
      { status: 'error', error: bodyResult.error },
      bodyResult.status
    );
  }

  const validation = parseAndValidatePayloadBytes(bodyResult.bytes);
  if (!validation.ok) {
    return createJsonResponse(
      { status: 'error', error: validation.error },
      validation.status
    );
  }

  if (authResult.sender !== validation.payload.sender) {
    return createJsonResponse(
      { status: 'error', error: 'sender_mismatch' },
      403
    );
  }

  const saveResult = await insertReceipt(validation.payload, env);
  if (!saveResult.ok) {
    if (saveResult.reason === 'duplicate') {
      return createJsonResponse(
        { status: 'error', error: 'duplicate_test_id' },
        409
      );
    }

    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }

  let receivedAtIso: string;
  try {
    receivedAtIso = formatJstIso(saveResult.received_at);
  } catch {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }

  return createJsonResponse(
    {
      status: 'received',
      test_id: saveResult.test_id,
      received_at: receivedAtIso,
    },
    201
  );
}

/**
 * GET /api/admin/ai-test/receipts の本体処理。
 * POST用トークンでは閲覧できず、管理者セッションCookieのみをサーバー側検証する。
 */
export async function handleAdminReceiptsGet(
  sessionCookieValue: string | undefined,
  deps: ReceiptsHandlerDeps = {}
): Promise<Response> {
  const env = deps.env ?? process.env;
  const nowMs = deps.nowMs ?? Date.now();
  const fetchReceipts = deps.fetchReceipts ?? fetchLatestAiPostTestReceipts;

  if (!isAiPostTestEnabled(env)) {
    return createJsonResponse({ status: 'error', error: 'not_found' }, 404);
  }

  if (!verifyAdminSessionToken(sessionCookieValue, env, nowMs)) {
    return createJsonResponse({ status: 'error', error: 'unauthorized' }, 401);
  }

  const fetchResult = await fetchReceipts(AI_POST_TEST_MAX_RECEIPTS, env);
  if (!fetchResult.ok) {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }

  const receipts: AiPostTestReceiptItem[] = fetchResult.receipts.map((row) => ({
    test_id: row.test_id,
    received_at_jst: formatJstDisplay(row.received_at),
    received_at_iso: formatJstIso(row.received_at),
    payload: row.payload,
  }));

  const fetchedAt = new Date(nowMs);
  return createJsonResponse(
    {
      status: 'ok',
      fetched_at_jst: formatJstDisplay(fetchedAt),
      fetched_at_iso: formatJstIso(fetchedAt),
      receipts,
    },
    200
  );
}
