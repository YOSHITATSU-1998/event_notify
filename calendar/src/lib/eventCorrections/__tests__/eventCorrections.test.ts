import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  handleAdminCorrectionRevokePost,
  handleAdminCorrectionsGet,
} from '../adminHandlers';
import { createAdminSessionToken } from '../auth';
import type { EventCorrectionsEnv } from '../config';
import type {
  EventCorrectionsRepository,
  InsertPendingParams,
  InsertPendingResult,
  RepoResult,
  TransitionPendingParams,
  TransitionResult,
} from '../db';
import {
  handleAiDisallowedMethod,
  handleAuditTargetGet,
  handleCorrectionRequestPost,
  handleCorrectionReviewPost,
  handlePendingListGet,
} from '../handlers';
import { normalizeDbTime } from '../time';
import type {
  AdminFilterStatus,
  AdminSortOrder,
  AdminStatusCounts,
  CorrectionRow,
  EventOriginRow,
} from '../types';

const BASE_NOW_MS = Date.parse('2026-12-25T06:00:00+09:00');
const HASH_A = 'a'.repeat(40);
const HASH_B = 'b'.repeat(40);
const HASH_MANUAL = 'c'.repeat(40);
const HASH_PAST = 'd'.repeat(40);
const HASH_FAR = 'e'.repeat(40);

function createEnv(
  overrides: Partial<EventCorrectionsEnv> = {}
): EventCorrectionsEnv {
  return {
    EVENT_CORRECTIONS_AI_ENABLED: 'true',
    EVENT_CORRECTIONS_ADMIN_ENABLED: 'true',
    EVENT_CORRECTIONS_TOKEN_AUDITOR: 'auditor-secret-token-123456',
    EVENT_CORRECTIONS_TOKEN_REVIEWER: 'reviewer-secret-token-654321',
    EVENT_CORRECTIONS_ADMIN_SESSION_SECRET: '0123456789abcdef0123456789abcdef',
    EVENT_CORRECTIONS_DAILY_LIMIT: '10',
    ADMIN_PASSWORD: 'admin-password',
    ...overrides,
  };
}

class InMemoryCorrectionsRepo implements EventCorrectionsRepository {
  events: EventOriginRow[] = [];
  corrections: CorrectionRow[] = [];
  nowMsProvider: () => number;
  failNextOriginLookup = false;
  conflictNextTransition = false;
  insertDelayMs = 0;

  constructor(
    initialEvents: EventOriginRow[] = [],
    nowMsProvider: () => number = () => BASE_NOW_MS
  ) {
    this.events = initialEvents.map((e) => ({ ...e }));
    this.nowMsProvider = nowMsProvider;
  }

  async findAutoEventsByDate(date: string): Promise<RepoResult<EventOriginRow[]>> {
    return {
      ok: true,
      data: this.events
        .filter((e) => e.date === date && e.event_type === 'auto')
        .map((e) => ({ ...e })),
    };
  }

  async findEventsByDataHashes(
    dataHashes: string[]
  ): Promise<RepoResult<EventOriginRow[]>> {
    const set = new Set(dataHashes);
    return {
      ok: true,
      data: this.events.filter((e) => set.has(e.data_hash)).map((e) => ({ ...e })),
    };
  }

  async findAutoEventByDataHash(
    dataHash: string
  ): Promise<RepoResult<EventOriginRow | null>> {
    if (this.failNextOriginLookup) {
      this.failNextOriginLookup = false;
      return { ok: false, reason: 'storage_error' };
    }
    const found =
      this.events.find(
        (e) => e.data_hash === dataHash && e.event_type === 'auto'
      ) ?? null;
    return { ok: true, data: found ? { ...found } : null };
  }

  async findCorrectionsByDataHashes(
    dataHashes: string[]
  ): Promise<RepoResult<CorrectionRow[]>> {
    const set = new Set(dataHashes);
    return {
      ok: true,
      data: this.corrections
        .filter((c) => set.has(c.data_hash))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((c) => ({ ...c })),
    };
  }

  async findCorrectionsByDataHash(
    dataHash: string
  ): Promise<RepoResult<CorrectionRow[]>> {
    return {
      ok: true,
      data: this.corrections
        .filter((c) => c.data_hash === dataHash)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((c) => ({ ...c })),
    };
  }

  async countRequestsCreatedInRange(
    startUtcIso: string,
    endUtcIso: string
  ): Promise<RepoResult<number>> {
    const count = this.corrections.filter(
      (c) => c.created_at >= startUtcIso && c.created_at < endUtcIso
    ).length;
    return { ok: true, data: count };
  }

  async insertPendingCorrection(
    params: InsertPendingParams
  ): Promise<InsertPendingResult> {
    if (this.insertDelayMs > 0) {
      await new Promise((r) => setTimeout(r, this.insertDelayMs));
    }

    // DB部分ユニーク制約 uq_event_corrections_active の再現:
    // WHERE status IN ('pending', 'approved', 'revoked')
    const hasActive = this.corrections.some(
      (c) =>
        c.data_hash === params.data_hash &&
        (c.status === 'pending' ||
          c.status === 'approved' ||
          c.status === 'revoked')
    );
    if (hasActive) {
      return { ok: false, reason: 'unique_violation' };
    }

    const row: CorrectionRow = {
      id: crypto.randomUUID(),
      data_hash: params.data_hash,
      snapshot_date: params.snapshot_date,
      snapshot_venue: params.snapshot_venue,
      snapshot_title: params.snapshot_title,
      original_time: normalizeDbTime(params.original_time),
      corrected_time: normalizeDbTime(params.corrected_time) ?? '',
      reason: params.reason,
      source_url: params.source_url,
      status: 'pending',
      requested_by: params.requested_by,
      review_comment: null,
      reviewed_by: null,
      created_at: new Date(this.nowMsProvider()).toISOString(),
      reviewed_at: null,
      revoked_at: null,
      revoked_by: null,
    };
    this.corrections.push(row);
    return { ok: true, data: { ...row } };
  }

  async findPendingCorrectionsFromDate(
    todayJst: string,
    limit: number
  ): Promise<RepoResult<CorrectionRow[]>> {
    const rows = this.corrections
      .filter((c) => c.status === 'pending' && c.snapshot_date >= todayJst)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .slice(0, limit)
      .map((c) => ({ ...c }));
    return { ok: true, data: rows };
  }

  async findCorrectionById(id: string): Promise<RepoResult<CorrectionRow | null>> {
    const found = this.corrections.find((c) => c.id === id) ?? null;
    return { ok: true, data: found ? { ...found } : null };
  }

  async transitionPendingCorrection(
    params: TransitionPendingParams
  ): Promise<TransitionResult> {
    if (this.conflictNextTransition) {
      this.conflictNextTransition = false;
      return { ok: false, reason: 'conflict' };
    }
    const row = this.corrections.find(
      (c) => c.id === params.id && c.status === 'pending'
    );
    if (!row) {
      return { ok: false, reason: 'conflict' };
    }

    row.status = params.decision;
    row.review_comment = params.review_comment;
    row.reviewed_by = params.reviewed_by;
    row.reviewed_at = new Date(this.nowMsProvider()).toISOString();
    return { ok: true, data: { ...row } };
  }

  async listAdminCorrections(
    status: AdminFilterStatus,
    sort: AdminSortOrder,
    limit: number
  ): Promise<RepoResult<CorrectionRow[]>> {
    let rows = [...this.corrections];
    // DB側で状態フィルタを先に適用してから limit をかける
    if (status !== 'all') {
      rows = rows.filter((r) => r.status === status);
    }
    if (sort === 'date_asc') {
      rows.sort((a, b) => {
        const d = a.snapshot_date.localeCompare(b.snapshot_date);
        return d !== 0 ? d : b.created_at.localeCompare(a.created_at);
      });
    } else {
      rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
    return { ok: true, data: rows.slice(0, limit).map((r) => ({ ...r })) };
  }

  async countCorrectionsByStatus(): Promise<RepoResult<AdminStatusCounts>> {
    const counts: AdminStatusCounts = {
      all: this.corrections.length,
      pending: 0,
      approved: 0,
      rejected: 0,
      revoked: 0,
    };
    for (const c of this.corrections) {
      counts[c.status] += 1;
    }
    return { ok: true, data: counts };
  }

  async revokeApprovedCorrection(id: string): Promise<TransitionResult> {
    const row = this.corrections.find(
      (c) => c.id === id && c.status === 'approved'
    );
    if (!row) {
      return { ok: false, reason: 'conflict' };
    }
    row.status = 'revoked';
    row.revoked_at = new Date(this.nowMsProvider()).toISOString();
    row.revoked_by = 'admin';
    return { ok: true, data: { ...row } };
  }
}

function makeDefaultEvents(): EventOriginRow[] {
  return [
    {
      data_hash: HASH_A,
      date: '2026-12-25',
      time: null,
      title: '第32回 日本もやし学会総会',
      venue: '福岡国際会議場',
      source_url: 'https://www.marinemesse.or.jp/congress/event/',
      event_type: 'auto',
    },
    {
      data_hash: HASH_B,
      date: '2026-12-26',
      time: '13:00',
      title: '福岡ライブ',
      venue: 'マリンメッセA館',
      source_url: 'https://www.marinemesse.or.jp/messe/event/',
      event_type: 'auto',
    },
    {
      data_hash: HASH_MANUAL,
      date: '2026-12-25',
      time: null,
      title: '手動登録イベント',
      venue: '箱崎宮',
      source_url: null,
      event_type: 'manual',
    },
    {
      data_hash: HASH_PAST,
      date: '2026-12-24',
      time: null,
      title: '昨日イベント',
      venue: '福岡サンパレス',
      source_url: 'https://www.f-sunpalace.com/hall/',
      event_type: 'auto',
    },
    {
      data_hash: HASH_FAR,
      date: '2027-03-10',
      time: null,
      title: '60日超先のイベント',
      venue: '福岡サンパレス',
      source_url: 'https://www.f-sunpalace.com/hall/',
      event_type: 'auto',
    },
  ];
}

function reqJson(
  url: string,
  method: string,
  body?: unknown,
  headers: Record<string, string> = {}
): Request {
  return new Request(url, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

test('認証・ロール分離・同一トークン誤設定拒否・許可外メソッド', async () => {
  const env = createEnv();
  const repo = new InMemoryCorrectionsRepo(makeDefaultEvents());

  // 未認証は401
  const rNoAuth = await handleAuditTargetGet(
    new Request('https://example.com/api/corrections/audit-target?date=2026-12-25'),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rNoAuth.status, 401);

  // GPT①トークンでGPT②エンドポイント(pending)は401
  const rCrossRole1 = await handlePendingListGet(
    new Request('https://example.com/api/corrections/pending', {
      headers: { Authorization: `Bearer ${env.EVENT_CORRECTIONS_TOKEN_AUDITOR}` },
    }),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rCrossRole1.status, 401);

  // GPT②トークンでGPT①エンドポイント(audit-target)は401
  const rCrossRole2 = await handleAuditTargetGet(
    new Request('https://example.com/api/corrections/audit-target?date=2026-12-25', {
      headers: { Authorization: `Bearer ${env.EVENT_CORRECTIONS_TOKEN_REVIEWER}` },
    }),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rCrossRole2.status, 401);

  // GPT①トークンによる review POST → 401
  const rAuditorReview = await handleCorrectionReviewPost(
    reqJson(
      'https://example.com/api/corrections/review',
      'POST',
      {
        id: crypto.randomUUID(),
        decision: 'approved',
        review_comment: '越権テスト',
      },
      { Authorization: `Bearer ${env.EVENT_CORRECTIONS_TOKEN_AUDITOR}` }
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rAuditorReview.status, 401);

  // GPT②トークンによる request POST → 401
  const rReviewerRequest = await handleCorrectionRequestPost(
    reqJson(
      'https://example.com/api/corrections/request',
      'POST',
      {
        data_hash: HASH_A,
        expected_original_time: null,
        corrected_time: '10:00',
        reason: '越権テスト',
        source_url: 'https://example.org/program',
      },
      { Authorization: `Bearer ${env.EVENT_CORRECTIONS_TOKEN_REVIEWER}` }
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rReviewerRequest.status, 401);

  // GPT①とGPT②のトークン同一設定 → fail-closed で認証拒否(401)
  const sameTokenEnv = createEnv({
    EVENT_CORRECTIONS_TOKEN_AUDITOR: 'same-token-value-123456',
    EVENT_CORRECTIONS_TOKEN_REVIEWER: 'same-token-value-123456',
  });
  const rSame1 = await handleAuditTargetGet(
    new Request('https://example.com/api/corrections/audit-target?date=2026-12-25', {
      headers: { Authorization: 'Bearer same-token-value-123456' },
    }),
    { env: sameTokenEnv, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rSame1.status, 401);

  // 許可外メソッド405（有効時）と404（無効時）
  assert.equal(handleAiDisallowedMethod('POST', env).status, 405);
  assert.equal(
    handleAiDisallowedMethod(
      'POST',
      createEnv({ EVENT_CORRECTIONS_AI_ENABLED: 'false' })
    ).status,
    404
  );
});

test('バリデーション: expected_original_time欠落拒否・明示null受理・各種入力制約', async () => {
  const env = createEnv();
  const repo = new InMemoryCorrectionsRepo(makeDefaultEvents());
  const auth = { Authorization: `Bearer ${env.EVENT_CORRECTIONS_TOKEN_AUDITOR}` };

  // expected_original_time のキー欠落 → 400 missing_fields
  const rMissing = await handleCorrectionRequestPost(
    reqJson(
      'https://example.com/api/corrections/request',
      'POST',
      {
        data_hash: HASH_A,
        corrected_time: '10:00',
        reason: '公式確認',
        source_url: 'https://example.org/program',
      },
      auth
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rMissing.status, 400);
  assert.equal((await rMissing.json()).error, 'missing_fields');

  // manual イベントは 404
  const rManual = await handleCorrectionRequestPost(
    reqJson(
      'https://example.com/api/corrections/request',
      'POST',
      {
        data_hash: HASH_MANUAL,
        expected_original_time: null,
        corrected_time: '10:00',
        reason: '公式確認',
        source_url: 'https://example.org/program',
      },
      auth
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rManual.status, 404);

  // 過去日および+60日超は 400 out_of_target_window
  for (const h of [HASH_PAST, HASH_FAR]) {
    const rWin = await handleCorrectionRequestPost(
      reqJson(
        'https://example.com/api/corrections/request',
        'POST',
        {
          data_hash: h,
          expected_original_time: null,
          corrected_time: '10:00',
          reason: '公式確認',
          source_url: 'https://example.org/program',
        },
        auth
      ),
      { env, nowMs: BASE_NOW_MS, repo }
    );
    assert.equal(rWin.status, 400);
    assert.equal((await rWin.json()).error, 'out_of_target_window');
  }

  // http:// URL は 400
  const rHttp = await handleCorrectionRequestPost(
    reqJson(
      'https://example.com/api/corrections/request',
      'POST',
      {
        data_hash: HASH_A,
        expected_original_time: null,
        corrected_time: '10:00',
        reason: '公式確認',
        source_url: 'http://example.org/program',
      },
      auth
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rHttp.status, 400);

  // expected_original_time 不一致 → 409 original_changed
  const rMismatch = await handleCorrectionRequestPost(
    reqJson(
      'https://example.com/api/corrections/request',
      'POST',
      {
        data_hash: HASH_B,
        expected_original_time: '12:00',
        corrected_time: '14:00',
        reason: '公式確認',
        source_url: 'https://example.org/program',
      },
      auth
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rMismatch.status, 409);
  assert.equal((await rMismatch.json()).error, 'original_changed');

  // 本文 8 KiB (8192 bytes) 超過 → 413 payload_too_large (request / review)
  const oversizedBody = JSON.stringify({
    data_hash: HASH_A,
    expected_original_time: null,
    corrected_time: '10:00',
    reason: 'あ'.repeat(3000), // 9000 bytes超
    source_url: 'https://example.org/program',
  });
  const r413Request = await handleCorrectionRequestPost(
    new Request('https://example.com/api/corrections/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...auth },
      body: oversizedBody,
    }),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(r413Request.status, 413);
  assert.equal((await r413Request.json()).error, 'payload_too_large');

  const authReviewer = {
    Authorization: `Bearer ${env.EVENT_CORRECTIONS_TOKEN_REVIEWER}`,
  };
  const r413Review = await handleCorrectionReviewPost(
    new Request('https://example.com/api/corrections/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authReviewer },
      body: JSON.stringify({
        id: crypto.randomUUID(),
        decision: 'approved',
        review_comment: 'あ'.repeat(3000),
      }),
    }),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(r413Review.status, 413);
  assert.equal((await r413Review.json()).error, 'payload_too_large');

  // Content-Type 不正 (text/plain) → 415 unsupported_media_type (request / review)
  const r415Request = await handleCorrectionRequestPost(
    new Request('https://example.com/api/corrections/request', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', ...auth },
      body: '{}',
    }),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(r415Request.status, 415);
  assert.equal((await r415Request.json()).error, 'unsupported_media_type');

  const r415Review = await handleCorrectionReviewPost(
    new Request('https://example.com/api/corrections/review', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', ...authReviewer },
      body: '{}',
    }),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(r415Review.status, 415);
  assert.equal((await r415Review.json()).error, 'unsupported_media_type');
});

test('同時送信・同時承認・承認済みと未審査の同時存在拒否・pending非公開reason・再取得整合', async () => {
  const env = createEnv();
  const repo = new InMemoryCorrectionsRepo(makeDefaultEvents());
  repo.insertDelayMs = 15; // 同時送信競合を再現

  const authAuditor = {
    Authorization: `Bearer ${env.EVENT_CORRECTIONS_TOKEN_AUDITOR}`,
  };
  const authReviewer = {
    Authorization: `Bearer ${env.EVENT_CORRECTIONS_TOKEN_REVIEWER}`,
  };

  const payload = {
    data_hash: HASH_A,
    expected_original_time: null,
    corrected_time: '10:00',
    reason: '主催者公式サイトで10:00を確認',
    source_url: 'https://example.org/program',
  };

  // 追加テスト1: 同一依頼の同時送信 → 1件のみ201、他方は409
  const [resA, resB] = await Promise.all([
    handleCorrectionRequestPost(
      reqJson('https://example.com/api/corrections/request', 'POST', payload, authAuditor),
      { env, nowMs: BASE_NOW_MS, repo }
    ),
    handleCorrectionRequestPost(
      reqJson('https://example.com/api/corrections/request', 'POST', payload, authAuditor),
      { env, nowMs: BASE_NOW_MS, repo }
    ),
  ]);
  const statuses = [resA.status, resB.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [201, 409]);
  assert.equal(repo.corrections.length, 1);

  // GET /api/corrections/pending に GPT① の reason が含まれないこと
  const pendingRes = await handlePendingListGet(
    new Request('https://example.com/api/corrections/pending', {
      headers: authReviewer,
    }),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(pendingRes.status, 200);
  const pendingJson = await pendingRes.json();
  assert.equal(pendingJson.pending_count, 1);
  assert.equal('reason' in pendingJson.items[0], false);
  const correctionId: string = pendingJson.items[0].id;

  // 追加テスト2: 同一依頼の同時承認 → 1件のみ200、他方は409
  const reviewBody = {
    id: correctionId,
    decision: 'approved',
    review_comment: '公式プログラム一致を確認',
  };
  const [rev1, rev2] = await Promise.all([
    handleCorrectionReviewPost(
      reqJson('https://example.com/api/corrections/review', 'POST', reviewBody, authReviewer),
      { env, nowMs: BASE_NOW_MS, repo }
    ),
    handleCorrectionReviewPost(
      reqJson('https://example.com/api/corrections/review', 'POST', reviewBody, authReviewer),
      { env, nowMs: BASE_NOW_MS, repo }
    ),
  ]);
  assert.deepEqual([rev1.status, rev2.status].sort((a, b) => a - b), [200, 409]);

  // 追加テスト3: 承認済みと未審査の同時存在 → API(409)およびDB部分ユニーク制約で拒否
  const resAfterApproved = await handleCorrectionRequestPost(
    reqJson(
      'https://example.com/api/corrections/request',
      'POST',
      { ...payload, corrected_time: '11:00' },
      authAuditor
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(resAfterApproved.status, 409);
  assert.equal((await resAfterApproved.json()).error, 'already_approved');

  const directInsert = await repo.insertPendingCorrection({
    data_hash: HASH_A,
    snapshot_date: '2026-12-25',
    snapshot_venue: '福岡国際会議場',
    snapshot_title: '第32回 日本もやし学会総会',
    original_time: null,
    corrected_time: '11:00',
    reason: '直接挿入テスト',
    source_url: 'https://example.org/program',
    requested_by: 'gpt_auditor',
  });
  assert.equal(directInsert.ok, false);
  if (!directInsert.ok) {
    assert.equal(directInsert.reason, 'unique_violation');
  }

  // 追加テスト8: 原本NULL＋補正済みイベントの再取得（二重補正なし・整合）
  const auditRes = await handleAuditTargetGet(
    new Request('https://example.com/api/corrections/audit-target?date=2026-12-25', {
      headers: authAuditor,
    }),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(auditRes.status, 200);
  const auditJson = await auditRes.json();
  assert.equal(auditJson.event_count, 1); // manual は除外
  assert.equal(auditJson.events[0].original_time, null);
  assert.equal(auditJson.events[0].effective_time, '10:00');
  assert.equal(auditJson.events[0].correction_status, 'approved');
});

test('審査前の原本変更(自動却下)・原本一時消失(pending維持)・DB一時障害(503/pending維持)', async () => {
  const env = createEnv();
  const repo = new InMemoryCorrectionsRepo(makeDefaultEvents());
  const authAuditor = {
    Authorization: `Bearer ${env.EVENT_CORRECTIONS_TOKEN_AUDITOR}`,
  };
  const authReviewer = {
    Authorization: `Bearer ${env.EVENT_CORRECTIONS_TOKEN_REVIEWER}`,
  };

  // 依頼を登録
  const reqRes = await handleCorrectionRequestPost(
    reqJson(
      'https://example.com/api/corrections/request',
      'POST',
      {
        data_hash: HASH_A,
        expected_original_time: null,
        corrected_time: '10:00',
        reason: '公式確認',
        source_url: 'https://example.org/program',
      },
      authAuditor
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(reqRes.status, 201);
  const { id } = await reqRes.json();

  // 1) DB一時障害 → 503、pending のまま維持
  repo.failNextOriginLookup = true;
  const r503 = await handleCorrectionReviewPost(
    reqJson(
      'https://example.com/api/corrections/review',
      'POST',
      { id, decision: 'approved', review_comment: '確認' },
      authReviewer
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(r503.status, 503);
  assert.equal(repo.corrections[0].status, 'pending');

  // 2) 原本の一時消失（削除〜再挿入の隙間）→ 自動却下せず pending 維持
  const savedEvent = repo.events.shift()!;
  const rMissing = await handleCorrectionReviewPost(
    reqJson(
      'https://example.com/api/corrections/review',
      'POST',
      { id, decision: 'approved', review_comment: '確認' },
      authReviewer
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rMissing.status, 409);
  assert.equal((await rMissing.json()).error, 'event_temporarily_missing');
  assert.equal(repo.corrections[0].status, 'pending');

  // 3) 原本が復活したが時刻が変更されていた場合:
  // 3a) 自動却下の遷移自体が他リクエストと競合(conflict)したときは 409 already_reviewed を返す
  repo.events.unshift({ ...savedEvent, time: '11:30' });
  repo.conflictNextTransition = true;
  const rAutoRejectConflict = await handleCorrectionReviewPost(
    reqJson(
      'https://example.com/api/corrections/review',
      'POST',
      { id, decision: 'approved', review_comment: '確認' },
      authReviewer
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rAutoRejectConflict.status, 409);
  assert.equal((await rAutoRejectConflict.json()).error, 'already_reviewed');
  assert.equal(repo.corrections[0].status, 'pending');

  // 3b) 自動却下が正常完了したときのみ 409 original_changed_auto_rejected を返す
  const rChanged = await handleCorrectionReviewPost(
    reqJson(
      'https://example.com/api/corrections/review',
      'POST',
      { id, decision: 'approved', review_comment: '確認' },
      authReviewer
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rChanged.status, 409);
  assert.equal((await rChanged.json()).error, 'original_changed_auto_rejected');
  assert.equal(repo.corrections[0].status, 'rejected');
  assert.equal(repo.corrections[0].reviewed_by, 'system');
  assert.equal(repo.corrections[0].review_comment, '原本変更により無効');
});

test('却下後の再申請(NULL比較含む)と、AI機能停止中の管理者取消・再申請全面ブロック', async () => {
  const env = createEnv();
  const repo = new InMemoryCorrectionsRepo(makeDefaultEvents());
  const authAuditor = {
    Authorization: `Bearer ${env.EVENT_CORRECTIONS_TOKEN_AUDITOR}`,
  };
  const authReviewer = {
    Authorization: `Bearer ${env.EVENT_CORRECTIONS_TOKEN_REVIEWER}`,
  };

  // 1) 依頼→却下
  const r1 = await handleCorrectionRequestPost(
    reqJson(
      'https://example.com/api/corrections/request',
      'POST',
      {
        data_hash: HASH_A,
        expected_original_time: null,
        corrected_time: '10:00',
        reason: '初回依頼',
        source_url: 'https://example.org/program',
      },
      authAuditor
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  const id1 = (await r1.json()).id;

  await handleCorrectionReviewPost(
    reqJson(
      'https://example.com/api/corrections/review',
      'POST',
      { id: id1, decision: 'rejected', review_comment: '時刻相違のため却下' },
      authReviewer
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );

  // 同一内容(original_time: null, corrected_time: '10:00')の再申請 → 409 already_rejected
  const rSameReject = await handleCorrectionRequestPost(
    reqJson(
      'https://example.com/api/corrections/request',
      'POST',
      {
        data_hash: HASH_A,
        expected_original_time: null,
        corrected_time: '10:00',
        reason: '再申請',
        source_url: 'https://example.org/program',
      },
      authAuditor
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rSameReject.status, 409);
  assert.equal((await rSameReject.json()).error, 'already_rejected');

  // 別時刻(11:00)なら再申請OK → 承認
  const rDiff = await handleCorrectionRequestPost(
    reqJson(
      'https://example.com/api/corrections/request',
      'POST',
      {
        data_hash: HASH_A,
        expected_original_time: null,
        corrected_time: '11:00',
        reason: '正しい公式時刻で再申請',
        source_url: 'https://example.org/program',
      },
      authAuditor
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rDiff.status, 201);
  const id2 = (await rDiff.json()).id;

  const rApprove = await handleCorrectionReviewPost(
    reqJson(
      'https://example.com/api/corrections/review',
      'POST',
      { id: id2, decision: 'approved', review_comment: '11:00一致' },
      authReviewer
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rApprove.status, 200);

  // 追加テスト5: AI機能停止中(EVENT_CORRECTIONS_AI_ENABLED=false)でも管理者は閲覧・取消可能
  const aiStoppedEnv = createEnv({
    EVENT_CORRECTIONS_AI_ENABLED: 'false',
    EVENT_CORRECTIONS_ADMIN_ENABLED: 'true',
  });

  const rAiBlocked = await handlePendingListGet(
    new Request('https://example.com/api/corrections/pending', {
      headers: authReviewer,
    }),
    { env: aiStoppedEnv, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rAiBlocked.status, 404);

  // 未認証（AIトークンをCookieに入れても）は401
  const rAdminUnauth = await handleAdminCorrectionsGet(
    new Request('https://example.com/api/admin/corrections?status=approved'),
    env.EVENT_CORRECTIONS_TOKEN_AUDITOR,
    { env: aiStoppedEnv, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rAdminUnauth.status, 401);

  // 正規の管理者セッションCookieで一覧閲覧＆取消成功
  const adminCookie = createAdminSessionToken(aiStoppedEnv, BASE_NOW_MS)!;
  const rAdminList = await handleAdminCorrectionsGet(
    new Request('https://example.com/api/admin/corrections?status=approved'),
    adminCookie,
    { env: aiStoppedEnv, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rAdminList.status, 200);
  const listJson = await rAdminList.json();
  assert.equal(listJson.is_shadow_mode, true);
  assert.equal(listJson.items.length, 1);
  assert.equal(listJson.items[0].is_currently_applied, true);

  const rRevoke = await handleAdminCorrectionRevokePost(id2, adminCookie, {
    env: aiStoppedEnv,
    nowMs: BASE_NOW_MS,
    repo,
  });
  assert.equal(rRevoke.status, 200);

  // AI機能再開後、管理者取消(revoked)イベントへの別時刻再申請も全面ブロック
  const rRevokedRetry = await handleCorrectionRequestPost(
    reqJson(
      'https://example.com/api/corrections/request',
      'POST',
      {
        data_hash: HASH_A,
        expected_original_time: null,
        corrected_time: '12:00',
        reason: '復活試行',
        source_url: 'https://example.org/program',
      },
      authAuditor
    ),
    { env, nowMs: BASE_NOW_MS, repo }
  );
  assert.equal(rRevokedRetry.status, 409);
  assert.equal((await rRevokedRetry.json()).error, 'revoked_by_admin');
});

test('追加テスト6: JST日付変更前後の日次上限切替と、管理画面200件超でのDB側先フィルタ', async () => {
  const env = createEnv({ EVENT_CORRECTIONS_DAILY_LIMIT: '2' });
  let currentNowMs = Date.parse('2026-12-25T23:59:50+09:00');
  const events: EventOriginRow[] = [1, 2, 3].map((n) => ({
    data_hash: String(n).repeat(40),
    date: '2026-12-27',
    time: null,
    title: `イベント${n}`,
    venue: 'マリンメッセA館',
    source_url: 'https://www.marinemesse.or.jp/messe/event/',
    event_type: 'auto',
  }));
  const repo = new InMemoryCorrectionsRepo(events, () => currentNowMs);
  const authAuditor = {
    Authorization: `Bearer ${env.EVENT_CORRECTIONS_TOKEN_AUDITOR}`,
  };

  // エラーや重複は日次上限に含まれないことを確認しつつ、2件登録
  for (const h of ['1'.repeat(40), '2'.repeat(40)]) {
    const r = await handleCorrectionRequestPost(
      reqJson(
        'https://example.com/api/corrections/request',
        'POST',
        {
          data_hash: h,
          expected_original_time: null,
          corrected_time: '10:00',
          reason: '確認済み',
          source_url: 'https://example.org/program',
        },
        authAuditor
      ),
      { env, nowMs: currentNowMs, repo }
    );
    assert.equal(r.status, 201);
  }

  // 23:59:50 JST に3件目 → 429 daily_limit_exceeded
  const r429 = await handleCorrectionRequestPost(
    reqJson(
      'https://example.com/api/corrections/request',
      'POST',
      {
        data_hash: '3'.repeat(40),
        expected_original_time: null,
        corrected_time: '10:00',
        reason: '上限超過テスト',
        source_url: 'https://example.org/program',
      },
      authAuditor
    ),
    { env, nowMs: currentNowMs, repo }
  );
  assert.equal(r429.status, 429);

  // 翌JST日（00:00:05 JST）に切替 → 登録成功(201)
  currentNowMs = Date.parse('2026-12-26T00:00:05+09:00');
  const rNextDay = await handleCorrectionRequestPost(
    reqJson(
      'https://example.com/api/corrections/request',
      'POST',
      {
        data_hash: '3'.repeat(40),
        expected_original_time: null,
        corrected_time: '10:00',
        reason: '翌日リセット確認',
        source_url: 'https://example.org/program',
      },
      authAuditor
    ),
    { env, nowMs: currentNowMs, repo }
  );
  assert.equal(rNextDay.status, 201);

  // 管理画面: 古い approved 2件の上に新しい rejected 205件が積まれていても、
  // status=approved の先フィルタにより確実に全2件が取得できること
  const bigRepo = new InMemoryCorrectionsRepo([], () => currentNowMs);
  for (let i = 0; i < 2; i++) {
    bigRepo.corrections.push({
      id: crypto.randomUUID(),
      data_hash: `a${String(i).padStart(39, '0')}`,
      snapshot_date: '2026-12-27',
      snapshot_venue: '会場',
      snapshot_title: `承認済み${i}`,
      original_time: null,
      corrected_time: '10:00',
      reason: 'ok',
      source_url: 'https://example.org',
      status: 'approved',
      requested_by: 'gpt_auditor',
      review_comment: 'ok',
      reviewed_by: 'gpt_reviewer',
      created_at: `2026-12-01T00:00:0${i}.000Z`,
      reviewed_at: `2026-12-01T00:05:0${i}.000Z`,
      revoked_at: null,
      revoked_by: null,
    });
  }
  for (let i = 0; i < 205; i++) {
    bigRepo.corrections.push({
      id: crypto.randomUUID(),
      data_hash: `b${String(i).padStart(39, '0')}`,
      snapshot_date: '2026-12-27',
      snapshot_venue: '会場',
      snapshot_title: `却下${i}`,
      original_time: null,
      corrected_time: '10:00',
      reason: 'ng',
      source_url: 'https://example.org',
      status: 'rejected',
      requested_by: 'gpt_auditor',
      review_comment: 'ng',
      reviewed_by: 'gpt_reviewer',
      created_at: new Date(Date.parse('2026-12-20T00:00:00Z') + i * 1000).toISOString(),
      reviewed_at: new Date(Date.parse('2026-12-20T00:05:00Z') + i * 1000).toISOString(),
      revoked_at: null,
      revoked_by: null,
    });
  }

  const adminCookie = createAdminSessionToken(env, currentNowMs)!;
  const rFiltered = await handleAdminCorrectionsGet(
    new Request('https://example.com/api/admin/corrections?status=approved'),
    adminCookie,
    { env, nowMs: currentNowMs, repo: bigRepo }
  );
  assert.equal(rFiltered.status, 200);
  const filteredJson = await rFiltered.json();
  assert.equal(filteredJson.items.length, 2);
  assert.equal(filteredJson.counts.all, 207);
  assert.equal(filteredJson.counts.approved, 2);
  assert.equal(filteredJson.counts.rejected, 205);
});
