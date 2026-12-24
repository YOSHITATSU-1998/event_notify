import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAdminSessionToken,
  verifyAdminPassword,
  verifyAdminSessionToken,
} from '../adminSession';
import type { AiPostTestEnv } from '../config';
import type { FetchReceiptsResult, InsertReceiptResult } from '../db';
import {
  handleAdminReceiptsGet,
  handleReceiveDisallowedMethod,
  handleReceivePost,
} from '../handlers';
import type { AiPostTestPayload, AiPostTestReceiptRow } from '../types';

const FIXED_NOW_MS = Date.parse('2026-12-25T06:00:00+09:00');

function createTestEnv(overrides: Partial<AiPostTestEnv> = {}): AiPostTestEnv {
  return {
    AI_POST_TEST_ENABLED: 'true',
    AI_POST_TEST_EXPIRES_AT: '2026-12-31T23:59:59+09:00',
    AI_POST_TEST_TOKEN_CONTROL: 'ctrl-secret-token-001',
    AI_POST_TEST_TOKEN_GPT: 'gpt-secret-token-002',
    AI_POST_TEST_TOKEN_GEMINI: 'gemini-secret-token-003',
    ADMIN_PASSWORD: 'test-admin-password',
    AI_POST_TEST_SESSION_SECRET: '0123456789abcdef0123456789abcdef',
    ...overrides,
  };
}

function createPostRequest(
  body: string,
  headers: Record<string, string> = {}
): Request {
  return new Request('https://www.fukuoka-events-calendar.com/api/test/receive', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body,
  });
}

test('正常保存・日本語絵文字・同一ID再送(409)で最初の記録を維持', async () => {
  const env = createTestEnv();
  const store = new Map<string, AiPostTestReceiptRow>();

  const insertReceipt = async (
    payload: AiPostTestPayload
  ): Promise<InsertReceiptResult> => {
    if (store.has(payload.test_id)) {
      return { ok: false, reason: 'duplicate' };
    }
    const receivedAt = '2026-12-24T21:00:12.000Z'; // 2026-12-25T06:00:12+09:00
    store.set(payload.test_id, {
      test_id: payload.test_id,
      received_at: receivedAt,
      payload,
    });
    return { ok: true, test_id: payload.test_id, received_at: receivedAt };
  };

  const firstPayload: AiPostTestPayload = {
    test_id: 'gpt-scheduled-001',
    sender: 'gpt',
    mode: 'scheduled',
    message: '福岡イベントカレンダー 通信確認 🍗',
  };

  const res1 = await handleReceivePost(
    createPostRequest(JSON.stringify(firstPayload), {
      Authorization: `Bearer ${env.AI_POST_TEST_TOKEN_GPT}`,
    }),
    { env, nowMs: FIXED_NOW_MS, insertReceipt }
  );

  assert.equal(res1.status, 201);
  assert.equal(res1.headers.get('cache-control'), 'no-store');
  const body1 = await res1.json();
  assert.deepEqual(body1, {
    status: 'received',
    test_id: 'gpt-scheduled-001',
    received_at: '2026-12-25T06:00:12+09:00',
  });

  // 同一test_idの再送（別メッセージ）→ 409、最初の記録が維持される
  const retryPayload: AiPostTestPayload = {
    ...firstPayload,
    message: '上書きされてはいけない再送メッセージ',
  };
  const res2 = await handleReceivePost(
    createPostRequest(JSON.stringify(retryPayload), {
      Authorization: `Bearer ${env.AI_POST_TEST_TOKEN_GPT}`,
    }),
    { env, nowMs: FIXED_NOW_MS, insertReceipt }
  );

  assert.equal(res2.status, 409);
  const body2 = await res2.json();
  assert.equal(body2.error, 'duplicate_test_id');
  assert.equal(
    store.get('gpt-scheduled-001')?.payload.message,
    '福岡イベントカレンダー 通信確認 🍗'
  );
});

test('認証なし・不正トークン・期限切れは401を返す', async () => {
  const env = createTestEnv();
  const payload = JSON.stringify({
    test_id: 'control-001',
    sender: 'control',
    mode: 'manual',
    message: 'hello',
  });

  // 認証ヘッダなし
  const noAuthRes = await handleReceivePost(createPostRequest(payload), {
    env,
    nowMs: FIXED_NOW_MS,
  });
  assert.equal(noAuthRes.status, 401);

  // 不正トークン
  const badTokenRes = await handleReceivePost(
    createPostRequest(payload, { Authorization: 'Bearer wrong-token' }),
    { env, nowMs: FIXED_NOW_MS }
  );
  assert.equal(badTokenRes.status, 401);

  // 期限切れ
  const expiredRes = await handleReceivePost(
    createPostRequest(payload, {
      Authorization: `Bearer ${env.AI_POST_TEST_TOKEN_CONTROL}`,
    }),
    {
      env,
      nowMs: Date.parse('2027-01-01T00:00:00+09:00'),
    }
  );
  assert.equal(expiredRes.status, 401);
  assert.equal((await expiredRes.json()).error, 'token_expired');

  // 誤設定で複数送信元に同一トークンが入っている場合も401 (fail-closed)
  const duplicateTokenEnv = createTestEnv({
    AI_POST_TEST_TOKEN_CONTROL: 'same-token',
    AI_POST_TEST_TOKEN_GPT: 'same-token',
  });
  const dupTokenRes = await handleReceivePost(
    createPostRequest(payload, { Authorization: 'Bearer same-token' }),
    { env: duplicateTokenEnv, nowMs: FIXED_NOW_MS }
  );
  assert.equal(dupTokenRes.status, 401);
});

test('トークン所有者とsenderが不一致なら403を返す', async () => {
  const env = createTestEnv();
  const payload = JSON.stringify({
    test_id: 'gemini-manual-001',
    sender: 'gemini',
    mode: 'manual',
    message: 'sender mismatch test',
  });

  const res = await handleReceivePost(
    createPostRequest(payload, {
      Authorization: `Bearer ${env.AI_POST_TEST_TOKEN_GPT}`,
    }),
    { env, nowMs: FIXED_NOW_MS }
  );

  assert.equal(res.status, 403);
  const json = await res.json();
  assert.equal(json.error, 'sender_mismatch');
});

test('本文不正(400)・容量超過(413)・形式違い(415)を厳密に拒否する', async () => {
  const env = createTestEnv();
  const authHeader = { Authorization: `Bearer ${env.AI_POST_TEST_TOKEN_CONTROL}` };

  // 415: Content-Type が text/plain
  const res415 = await handleReceivePost(
    createPostRequest(
      JSON.stringify({
        test_id: 'control-001',
        sender: 'control',
        mode: 'manual',
        message: 'ok',
      }),
      { ...authHeader, 'Content-Type': 'text/plain' }
    ),
    { env, nowMs: FIXED_NOW_MS }
  );
  assert.equal(res415.status, 415);

  // 413: 本文が4KiB(4096 bytes)超過
  const oversized = JSON.stringify({
    test_id: 'control-002',
    sender: 'control',
    mode: 'manual',
    message: 'あ'.repeat(1400), // 4200 bytes超
  });
  const res413 = await handleReceivePost(
    createPostRequest(oversized, authHeader),
    { env, nowMs: FIXED_NOW_MS }
  );
  assert.equal(res413.status, 413);

  // 400: 余分な項目
  const resExtra = await handleReceivePost(
    createPostRequest(
      JSON.stringify({
        test_id: 'control-003',
        sender: 'control',
        mode: 'manual',
        message: 'ok',
        extra: 'ng',
      }),
      authHeader
    ),
    { env, nowMs: FIXED_NOW_MS }
  );
  assert.equal(resExtra.status, 400);
  assert.equal((await resExtra.json()).error, 'unexpected_fields');

  // 400: 試験表にない sender x mode 組み合わせ (control + scheduled)
  const resBadPair = await handleReceivePost(
    createPostRequest(
      JSON.stringify({
        test_id: 'control-004',
        sender: 'control',
        mode: 'scheduled',
        message: 'ok',
      }),
      authHeader
    ),
    { env, nowMs: FIXED_NOW_MS }
  );
  assert.equal(resBadPair.status, 400);
  assert.equal((await resBadPair.json()).error, 'invalid_sender_or_mode');

  // 400: message が空白のみ
  const resBlankMsg = await handleReceivePost(
    createPostRequest(
      JSON.stringify({
        test_id: 'control-005',
        sender: 'control',
        mode: 'manual',
        message: '   　\n\t  ',
      }),
      authHeader
    ),
    { env, nowMs: FIXED_NOW_MS }
  );
  assert.equal(resBlankMsg.status, 400);
  assert.equal((await resBlankMsg.json()).error, 'invalid_message');

  // 400: message が501文字
  const resTooLongMsg = await handleReceivePost(
    createPostRequest(
      JSON.stringify({
        test_id: 'control-006',
        sender: 'control',
        mode: 'manual',
        message: 'a'.repeat(501),
      }),
      authHeader
    ),
    { env, nowMs: FIXED_NOW_MS }
  );
  assert.equal(resTooLongMsg.status, 400);

  // 400: test_id に許可外文字
  const resBadId = await handleReceivePost(
    createPostRequest(
      JSON.stringify({
        test_id: 'control/007',
        sender: 'control',
        mode: 'manual',
        message: 'ok',
      }),
      authHeader
    ),
    { env, nowMs: FIXED_NOW_MS }
  );
  assert.equal(resBadId.status, 400);

  // 400: 不正JSON
  const resBadJson = await handleReceivePost(
    createPostRequest('{not-json', authHeader),
    { env, nowMs: FIXED_NOW_MS }
  );
  assert.equal(resBadJson.status, 400);
});

test('機能無効時は404、許可外メソッドは405を返す', async () => {
  const disabledEnv = createTestEnv({ AI_POST_TEST_ENABLED: undefined });
  const resDisabledPost = await handleReceivePost(
    createPostRequest('{}'),
    { env: disabledEnv, nowMs: FIXED_NOW_MS }
  );
  assert.equal(resDisabledPost.status, 404);

  const resDisabledGet = handleReceiveDisallowedMethod(disabledEnv);
  assert.equal(resDisabledGet.status, 404);

  const enabledEnv = createTestEnv();
  const res405 = handleReceiveDisallowedMethod(enabledEnv);
  assert.equal(res405.status, 405);
  assert.equal(res405.headers.get('allow'), 'POST');
});

test('DB書き込み失敗時は503を返し、成功応答や秘密情報を含めない', async () => {
  const env = createTestEnv();
  const failingInsert = async (): Promise<InsertReceiptResult> => ({
    ok: false,
    reason: 'storage_error',
  });

  const res = await handleReceivePost(
    createPostRequest(
      JSON.stringify({
        test_id: 'gemini-scheduled-001',
        sender: 'gemini',
        mode: 'scheduled',
        message: 'db error test',
      }),
      { Authorization: `Bearer ${env.AI_POST_TEST_TOKEN_GEMINI}` }
    ),
    { env, nowMs: FIXED_NOW_MS, insertReceipt: failingInsert }
  );

  assert.equal(res.status, 503);
  const rawText = await res.text();
  assert.ok(!rawText.includes(env.AI_POST_TEST_TOKEN_GEMINI!));
  assert.deepEqual(JSON.parse(rawText), {
    status: 'error',
    error: 'storage_unavailable',
  });
});

test('管理者セッション認証と未認証の履歴閲覧拒否(401)を検証する', async () => {
  const env = createTestEnv();

  // パスワード検証
  assert.equal(verifyAdminPassword('wrong', env).ok, false);
  assert.equal(verifyAdminPassword('test-admin-password', env).ok, true);

  // 未認証（Cookieなし）→ 401
  const resNoCookie = await handleAdminReceiptsGet(undefined, {
    env,
    nowMs: FIXED_NOW_MS,
  });
  assert.equal(resNoCookie.status, 401);

  // POST用トークンをCookieに入れても閲覧不可 → 401
  const resPostTokenAsCookie = await handleAdminReceiptsGet(
    env.AI_POST_TEST_TOKEN_GPT,
    { env, nowMs: FIXED_NOW_MS }
  );
  assert.equal(resPostTokenAsCookie.status, 401);

  // 正常な管理者セッションCookie → 200 & no-store
  const sessionToken = createAdminSessionToken(env, FIXED_NOW_MS);
  assert.ok(sessionToken);
  assert.equal(verifyAdminSessionToken(sessionToken, env, FIXED_NOW_MS), true);

  const mockFetch = async (): Promise<FetchReceiptsResult> => ({
    ok: true,
    receipts: [
      {
        test_id: 'control-001',
        received_at: '2026-12-24T21:00:12.000Z',
        payload: {
          test_id: 'control-001',
          sender: 'control',
          mode: 'manual',
          message: '疎通確認 🍗',
        },
      },
    ],
  });

  const resOk = await handleAdminReceiptsGet(sessionToken, {
    env,
    nowMs: FIXED_NOW_MS,
    fetchReceipts: mockFetch,
  });
  assert.equal(resOk.status, 200);
  assert.equal(resOk.headers.get('cache-control'), 'no-store');
  const bodyOk = await resOk.json();
  assert.equal(bodyOk.receipts.length, 1);
  assert.equal(bodyOk.receipts[0].received_at_jst, '2026/12/25 06:00:12 JST');

  // 期限切れセッションCookie → 401
  const resExpiredSession = await handleAdminReceiptsGet(sessionToken, {
    env,
    nowMs: FIXED_NOW_MS + 13 * 60 * 60 * 1000,
    fetchReceipts: mockFetch,
  });
  assert.equal(resExpiredSession.status, 401);

  // 機能無効時は有効Cookieでも404
  const resDisabled = await handleAdminReceiptsGet(sessionToken, {
    env: createTestEnv({ AI_POST_TEST_ENABLED: 'false' }),
    nowMs: FIXED_NOW_MS,
    fetchReceipts: mockFetch,
  });
  assert.equal(resDisabled.status, 404);
});
