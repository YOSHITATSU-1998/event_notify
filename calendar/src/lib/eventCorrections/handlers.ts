import { verifyAiBearerToken } from './auth';
import {
  EVENT_CORRECTIONS_PENDING_LIMIT,
  EVENT_CORRECTIONS_TARGET_WINDOW_DAYS,
  type EventCorrectionsEnv,
  getDailyRequestLimit,
  isCorrectionsAiEnabled,
} from './config';
import {
  createSupabaseCorrectionsRepository,
  type EventCorrectionsRepository,
} from './db';
import {
  addDaysToDateStr,
  formatJstIso,
  getJstDayBoundsUtcIso,
  getJstTodayDateStr,
  normalizeDbTime,
} from './time';
import type {
  AuditCorrectionStatus,
  AuditTargetEvent,
  CorrectionRow,
  PendingCorrectionItem,
} from './types';
import {
  isJsonContentType,
  parseCorrectionRequestBytes,
  parseCorrectionReviewBytes,
  readBoundedBodyBytes,
  validateDateQueryValues,
} from './validation';

const JSON_NO_STORE_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

export type AiHandlerDeps = {
  env?: EventCorrectionsEnv;
  nowMs?: number;
  repo?: EventCorrectionsRepository | null;
  onApproved?: () => void;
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

export function handleAiDisallowedMethod(
  allowedMethods: string,
  env: EventCorrectionsEnv = process.env
): Response {
  if (!isCorrectionsAiEnabled(env)) {
    return createJsonResponse({ status: 'error', error: 'not_found' }, 404);
  }
  return createJsonResponse(
    { status: 'error', error: 'method_not_allowed' },
    405,
    { Allow: allowedMethods }
  );
}

function resolveRepository(
  deps: AiHandlerDeps,
  env: EventCorrectionsEnv
): EventCorrectionsRepository | null {
  if (deps.repo !== undefined) {
    return deps.repo;
  }
  return createSupabaseCorrectionsRepository(env);
}

function pickRepresentativeStatus(rows: CorrectionRow[]): {
  status: AuditCorrectionStatus;
  approvedRow: CorrectionRow | null;
} {
  if (rows.length === 0) {
    return { status: 'none', approvedRow: null };
  }

  const revoked = rows.find((r) => r.status === 'revoked');
  if (revoked) {
    return { status: 'revoked', approvedRow: null };
  }

  const approved = rows.find((r) => r.status === 'approved');
  if (approved) {
    return { status: 'approved', approvedRow: approved };
  }

  const pending = rows.find((r) => r.status === 'pending');
  if (pending) {
    return { status: 'pending', approvedRow: null };
  }

  return { status: 'rejected', approvedRow: null };
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * GET /api/corrections/audit-target?date=YYYY-MM-DD（GPT①専用）
 */
export async function handleAuditTargetGet(
  request: Request,
  deps: AiHandlerDeps = {}
): Promise<Response> {
  const env = deps.env ?? process.env;
  const nowMs = deps.nowMs ?? Date.now();

  if (!isCorrectionsAiEnabled(env)) {
    return createJsonResponse({ status: 'error', error: 'not_found' }, 404);
  }

  if (!verifyAiBearerToken(request.headers.get('authorization'), 'auditor', env)) {
    return createJsonResponse({ status: 'error', error: 'unauthorized' }, 401);
  }

  const url = new URL(request.url);
  const targetDate = validateDateQueryValues(url.searchParams.getAll('date'));
  if (!targetDate) {
    return createJsonResponse({ status: 'error', error: 'invalid_date' }, 400);
  }

  const repo = resolveRepository(deps, env);
  if (!repo) {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }

  const eventsRes = await repo.findAutoEventsByDate(targetDate);
  if (!eventsRes.ok) {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }

  const hashes = Array.from(
    new Set(eventsRes.data.map((e) => e.data_hash).filter(Boolean))
  );
  const correctionsRes = await repo.findCorrectionsByDataHashes(hashes);
  if (!correctionsRes.ok) {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }

  const byHash = new Map<string, CorrectionRow[]>();
  for (const row of correctionsRes.data) {
    const list = byHash.get(row.data_hash) ?? [];
    list.push(row);
    byHash.set(row.data_hash, list);
  }

  const events: AuditTargetEvent[] = eventsRes.data
    .map((ev) => {
      const originalTime = normalizeDbTime(ev.time);
      const history = byHash.get(ev.data_hash) ?? [];
      const { status, approvedRow } = pickRepresentativeStatus(history);

      let effectiveTime = originalTime;
      if (
        approvedRow &&
        normalizeDbTime(approvedRow.original_time) === originalTime
      ) {
        effectiveTime = normalizeDbTime(approvedRow.corrected_time);
      }

      return {
        data_hash: ev.data_hash,
        date: ev.date,
        venue: ev.venue,
        title: ev.title,
        original_time: originalTime,
        effective_time: effectiveTime,
        correction_status: status,
        source_url: ev.source_url,
      };
    })
    .sort((a, b) => {
      const tA = a.effective_time ?? '99:99';
      const tB = b.effective_time ?? '99:99';
      const td = compareStrings(tA, tB);
      if (td !== 0) return td;
      const vd = compareStrings(a.venue, b.venue);
      if (vd !== 0) return vd;
      return compareStrings(a.title, b.title);
    });

  return createJsonResponse(
    {
      status: 'ok',
      target_date: targetDate,
      generated_at: formatJstIso(new Date(nowMs)),
      event_count: events.length,
      events,
    },
    200
  );
}

function classifyExistingConflict(
  existingRows: CorrectionRow[],
  originalTime: string | null,
  correctedTime: string
):
  | 'revoked_by_admin'
  | 'already_pending'
  | 'already_approved'
  | 'already_rejected'
  | null {
  if (existingRows.some((r) => r.status === 'revoked')) {
    return 'revoked_by_admin';
  }
  if (existingRows.some((r) => r.status === 'pending')) {
    return 'already_pending';
  }
  if (existingRows.some((r) => r.status === 'approved')) {
    return 'already_approved';
  }
  const sameRejected = existingRows.some(
    (r) =>
      r.status === 'rejected' &&
      normalizeDbTime(r.original_time) === originalTime &&
      normalizeDbTime(r.corrected_time) === correctedTime
  );
  if (sameRejected) {
    return 'already_rejected';
  }
  return null;
}

/**
 * POST /api/corrections/request（GPT①専用）
 */
export async function handleCorrectionRequestPost(
  request: Request,
  deps: AiHandlerDeps = {}
): Promise<Response> {
  const env = deps.env ?? process.env;
  const nowMs = deps.nowMs ?? Date.now();

  if (!isCorrectionsAiEnabled(env)) {
    return createJsonResponse({ status: 'error', error: 'not_found' }, 404);
  }

  if (!verifyAiBearerToken(request.headers.get('authorization'), 'auditor', env)) {
    return createJsonResponse({ status: 'error', error: 'unauthorized' }, 401);
  }

  if (!isJsonContentType(request.headers.get('content-type'))) {
    return createJsonResponse(
      { status: 'error', error: 'unsupported_media_type' },
      415
    );
  }

  const bodyRes = await readBoundedBodyBytes(request);
  if (!bodyRes.ok) {
    return createJsonResponse(
      { status: 'error', error: bodyRes.error },
      bodyRes.status
    );
  }

  const parsed = parseCorrectionRequestBytes(bodyRes.bytes);
  if (!parsed.ok) {
    return createJsonResponse(
      { status: 'error', error: parsed.error },
      parsed.status
    );
  }

  const input = parsed.value;
  const repo = resolveRepository(deps, env);
  if (!repo) {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }

  // 1. 原本イベントの実在および auto 種別確認
  const eventRes = await repo.findAutoEventByDataHash(input.data_hash);
  if (!eventRes.ok) {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }
  const originEvent = eventRes.data;
  if (!originEvent) {
    return createJsonResponse(
      { status: 'error', error: 'event_not_found' },
      404
    );
  }

  // 2. 対象ウィンドウ（JST当日 〜 +60日）確認
  const todayJst = getJstTodayDateStr(nowMs);
  const maxDateJst = addDaysToDateStr(
    todayJst,
    EVENT_CORRECTIONS_TARGET_WINDOW_DAYS
  );
  if (originEvent.date < todayJst || originEvent.date > maxDateJst) {
    return createJsonResponse(
      { status: 'error', error: 'out_of_target_window' },
      400
    );
  }

  // 3. 原本時刻の現在値一致確認（TOCTOU防止）
  const currentOriginalTime = normalizeDbTime(originEvent.time);
  if (currentOriginalTime !== input.expected_original_time) {
    return createJsonResponse(
      { status: 'error', error: 'original_changed' },
      409
    );
  }

  // 4. 変更有無確認
  if (currentOriginalTime === input.corrected_time) {
    return createJsonResponse({ status: 'error', error: 'no_change' }, 400);
  }

  // 5. 重複・復活防止チェック（日次上限より前にチェックし重複を409で明確に返す）
  const existingRes = await repo.findCorrectionsByDataHash(input.data_hash);
  if (!existingRes.ok) {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }
  const conflictReason = classifyExistingConflict(
    existingRes.data,
    currentOriginalTime,
    input.corrected_time
  );
  if (conflictReason) {
    return createJsonResponse(
      { status: 'error', error: conflictReason },
      409
    );
  }

  // 6. JST日次上限チェック（登録成功件数のみ対象・暴走抑制目的の概算上限）
  const dailyLimit = getDailyRequestLimit(env);
  const { startUtcIso, endUtcIso } = getJstDayBoundsUtcIso(nowMs);
  const countRes = await repo.countRequestsCreatedInRange(startUtcIso, endUtcIso);
  if (!countRes.ok) {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }
  if (countRes.data >= dailyLimit) {
    return createJsonResponse(
      { status: 'error', error: 'daily_limit_exceeded' },
      429
    );
  }

  // 7. 原本実レコードからスナップショットを詰めて INSERT
  const insertRes = await repo.insertPendingCorrection({
    data_hash: originEvent.data_hash,
    snapshot_date: originEvent.date,
    snapshot_venue: originEvent.venue,
    snapshot_title: originEvent.title,
    original_time: currentOriginalTime,
    corrected_time: input.corrected_time,
    reason: input.reason,
    source_url: input.source_url,
    requested_by: 'gpt_auditor',
  });

  if (!insertRes.ok) {
    if (insertRes.reason === 'unique_violation') {
      // 同時送信による部分ユニーク制約衝突 → 最新状態から適切な409理由コードを返す
      const retryExisting = await repo.findCorrectionsByDataHash(input.data_hash);
      const code = retryExisting.ok
        ? (classifyExistingConflict(
            retryExisting.data,
            currentOriginalTime,
            input.corrected_time
          ) ?? 'already_pending')
        : 'already_pending';
      return createJsonResponse({ status: 'error', error: code }, 409);
    }

    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }

  return createJsonResponse(
    {
      status: 'created',
      id: insertRes.data.id,
      data_hash: insertRes.data.data_hash,
      correction_status: insertRes.data.status,
      created_at: formatJstIso(insertRes.data.created_at),
    },
    201
  );
}

/**
 * GET /api/corrections/pending（GPT②専用）
 * 独立審査のバイアス軽減のため、GPT①の reason は意図的に返却しない。
 */
export async function handlePendingListGet(
  request: Request,
  deps: AiHandlerDeps = {}
): Promise<Response> {
  const env = deps.env ?? process.env;
  const nowMs = deps.nowMs ?? Date.now();

  if (!isCorrectionsAiEnabled(env)) {
    return createJsonResponse({ status: 'error', error: 'not_found' }, 404);
  }

  if (!verifyAiBearerToken(request.headers.get('authorization'), 'reviewer', env)) {
    return createJsonResponse({ status: 'error', error: 'unauthorized' }, 401);
  }

  const repo = resolveRepository(deps, env);
  if (!repo) {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }

  const todayJst = getJstTodayDateStr(nowMs);
  const pendingRes = await repo.findPendingCorrectionsFromDate(
    todayJst,
    EVENT_CORRECTIONS_PENDING_LIMIT
  );
  if (!pendingRes.ok) {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }

  const items: PendingCorrectionItem[] = pendingRes.data.map((row) => ({
    id: row.id,
    data_hash: row.data_hash,
    date: row.snapshot_date,
    venue: row.snapshot_venue,
    title: row.snapshot_title,
    original_time: normalizeDbTime(row.original_time),
    corrected_time: normalizeDbTime(row.corrected_time) ?? '',
    source_url: row.source_url,
    created_at: formatJstIso(row.created_at),
  }));

  return createJsonResponse(
    {
      status: 'ok',
      generated_at: formatJstIso(new Date(nowMs)),
      pending_count: items.length,
      items,
    },
    200
  );
}

/**
 * POST /api/corrections/review（GPT②専用）
 */
export async function handleCorrectionReviewPost(
  request: Request,
  deps: AiHandlerDeps = {}
): Promise<Response> {
  const env = deps.env ?? process.env;
  const nowMs = deps.nowMs ?? Date.now();

  if (!isCorrectionsAiEnabled(env)) {
    return createJsonResponse({ status: 'error', error: 'not_found' }, 404);
  }

  if (!verifyAiBearerToken(request.headers.get('authorization'), 'reviewer', env)) {
    return createJsonResponse({ status: 'error', error: 'unauthorized' }, 401);
  }

  if (!isJsonContentType(request.headers.get('content-type'))) {
    return createJsonResponse(
      { status: 'error', error: 'unsupported_media_type' },
      415
    );
  }

  const bodyRes = await readBoundedBodyBytes(request);
  if (!bodyRes.ok) {
    return createJsonResponse(
      { status: 'error', error: bodyRes.error },
      bodyRes.status
    );
  }

  const parsed = parseCorrectionReviewBytes(bodyRes.bytes);
  if (!parsed.ok) {
    return createJsonResponse(
      { status: 'error', error: parsed.error },
      parsed.status
    );
  }

  const input = parsed.value;
  const repo = resolveRepository(deps, env);
  if (!repo) {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }

  // 1. 対象レコード確認
  const targetRes = await repo.findCorrectionById(input.id);
  if (!targetRes.ok) {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }
  const target = targetRes.data;
  if (!target) {
    return createJsonResponse({ status: 'error', error: 'not_found' }, 404);
  }

  if (target.status !== 'pending') {
    return createJsonResponse(
      { status: 'error', error: 'already_reviewed' },
      409
    );
  }

  const todayJst = getJstTodayDateStr(nowMs);
  if (target.snapshot_date < todayJst) {
    return createJsonResponse(
      { status: 'error', error: 'event_already_past' },
      400
    );
  }

  // 2. 承認時は審査時点の原本照合を実施
  if (input.decision === 'approved') {
    const originRes = await repo.findAutoEventByDataHash(target.data_hash);
    if (!originRes.ok) {
      // DB一時障害時は pending 維持
      return createJsonResponse(
        { status: 'error', error: 'storage_unavailable' },
        503
      );
    }

    const originEvent = originRes.data;
    if (!originEvent) {
      // 一時的なスクレイパー再挿入の隙間などを考慮し、自動却下せず pending を維持する
      return createJsonResponse(
        { status: 'error', error: 'event_temporarily_missing' },
        409
      );
    }

    const currentOriginTime = normalizeDbTime(originEvent.time);
    const targetOriginTime = normalizeDbTime(target.original_time);
    if (currentOriginTime !== targetOriginTime) {
      // 原本が実在し時刻変更が確定した場合は、pending 取り残し防止のためシステム自動却下
      const autoReject = await repo.transitionPendingCorrection({
        id: target.id,
        decision: 'rejected',
        review_comment: '原本変更により無効',
        reviewed_by: 'system',
      });
      if (!autoReject.ok) {
        if (autoReject.reason === 'conflict') {
          return createJsonResponse(
            { status: 'error', error: 'already_reviewed' },
            409
          );
        }
        return createJsonResponse(
          { status: 'error', error: 'storage_unavailable' },
          503
        );
      }
      return createJsonResponse(
        { status: 'error', error: 'original_changed_auto_rejected' },
        409
      );
    }
  }

  // 3. 原子的ステータス遷移（WHERE id = $1 AND status = 'pending'）
  const transitionRes = await repo.transitionPendingCorrection({
    id: target.id,
    decision: input.decision,
    review_comment: input.review_comment,
    reviewed_by: 'gpt_reviewer',
  });

  if (!transitionRes.ok) {
    if (transitionRes.reason === 'conflict') {
      return createJsonResponse(
        { status: 'error', error: 'already_reviewed' },
        409
      );
    }
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }

  if (transitionRes.data.status === 'approved') {
    deps.onApproved?.();
  }

  return createJsonResponse(
    {
      status: 'reviewed',
      id: transitionRes.data.id,
      decision: transitionRes.data.status,
      reviewed_at: formatJstIso(
        transitionRes.data.reviewed_at ?? new Date(nowMs)
      ),
    },
    200
  );
}
