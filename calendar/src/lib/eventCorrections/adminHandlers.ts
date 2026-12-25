import { verifyAdminSessionToken } from './auth';
import {
  EVENT_CORRECTIONS_ADMIN_LIST_LIMIT,
  EVENT_CORRECTIONS_IS_SHADOW_MODE,
  type EventCorrectionsEnv,
  isCorrectionsAdminEnabled,
} from './config';
import {
  createSupabaseCorrectionsRepository,
  type EventCorrectionsRepository,
} from './db';
import { createJsonResponse } from './handlers';
import { formatJstDisplay, formatJstIso, normalizeDbTime } from './time';
import type { AdminCorrectionItem, EventOriginRow } from './types';
import { isValidUuid, parseAdminListParams } from './validation';

export type AdminHandlerDeps = {
  env?: EventCorrectionsEnv;
  nowMs?: number;
  repo?: EventCorrectionsRepository | null;
  onRevoked?: () => void;
};

function resolveRepository(
  deps: AdminHandlerDeps,
  env: EventCorrectionsEnv
): EventCorrectionsRepository | null {
  if (deps.repo !== undefined) {
    return deps.repo;
  }
  return createSupabaseCorrectionsRepository(env);
}

/**
 * GET /api/admin/corrections?status=...&sort=...（管理者Cookie認証専用）
 * AI機能停止中（EVENT_CORRECTIONS_AI_ENABLED=false）でも、
 * EVENT_CORRECTIONS_ADMIN_ENABLED=true なら閲覧・取消が可能。
 */
export async function handleAdminCorrectionsGet(
  request: Request,
  sessionCookieValue: string | undefined,
  deps: AdminHandlerDeps = {}
): Promise<Response> {
  const env = deps.env ?? process.env;
  const nowMs = deps.nowMs ?? Date.now();

  if (!isCorrectionsAdminEnabled(env)) {
    return createJsonResponse({ status: 'error', error: 'not_found' }, 404);
  }

  if (!verifyAdminSessionToken(sessionCookieValue, env, nowMs)) {
    return createJsonResponse({ status: 'error', error: 'unauthorized' }, 401);
  }

  const repo = resolveRepository(deps, env);
  if (!repo) {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }

  const url = new URL(request.url);
  const { status, sort } = parseAdminListParams(url.searchParams);

  const [listRes, countsRes] = await Promise.all([
    repo.listAdminCorrections(status, sort, EVENT_CORRECTIONS_ADMIN_LIST_LIMIT),
    repo.countCorrectionsByStatus(),
  ]);

  if (!listRes.ok || !countsRes.ok) {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }

  const uniqueHashes = Array.from(
    new Set(listRes.data.map((r) => r.data_hash).filter(Boolean))
  );
  const eventsRes = await repo.findEventsByDataHashes(uniqueHashes);
  if (!eventsRes.ok) {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }

  const eventMap = new Map<string, EventOriginRow>();
  for (const ev of eventsRes.data) {
    eventMap.set(ev.data_hash, ev);
  }

  const items: AdminCorrectionItem[] = listRes.data.map((row) => {
    const origin = eventMap.get(row.data_hash) ?? null;
    const originalTime = normalizeDbTime(row.original_time);
    const correctedTime = normalizeDbTime(row.corrected_time) ?? '';
    const currentOriginTime = origin ? normalizeDbTime(origin.time) : null;
    const eventExists = origin !== null;

    const isCurrentlyApplied =
      row.status === 'approved' &&
      origin !== null &&
      origin.event_type === 'auto' &&
      originalTime === currentOriginTime;

    return {
      id: row.id,
      data_hash: row.data_hash,
      snapshot_date: row.snapshot_date,
      snapshot_venue: row.snapshot_venue,
      snapshot_title: row.snapshot_title,
      original_time: originalTime,
      corrected_time: correctedTime,
      current_original_time: currentOriginTime,
      event_exists: eventExists,
      is_currently_applied: isCurrentlyApplied,
      reason: row.reason,
      source_url: row.source_url,
      status: row.status,
      requested_by: row.requested_by,
      review_comment: row.review_comment,
      reviewed_by: row.reviewed_by,
      created_at_jst: formatJstDisplay(row.created_at) ?? '-',
      reviewed_at_jst: formatJstDisplay(row.reviewed_at),
      revoked_at_jst: formatJstDisplay(row.revoked_at),
      revoked_by: row.revoked_by,
    };
  });

  const fetchedAt = new Date(nowMs);
  return createJsonResponse(
    {
      status: 'ok',
      is_shadow_mode: EVENT_CORRECTIONS_IS_SHADOW_MODE,
      filter_status: status,
      sort_order: sort,
      fetched_at_jst: formatJstDisplay(fetchedAt),
      fetched_at_iso: formatJstIso(fetchedAt),
      counts: countsRes.data,
      items,
    },
    200
  );
}

/**
 * POST /api/admin/corrections/[id]/revoke（管理者Cookie認証専用）
 */
export async function handleAdminCorrectionRevokePost(
  id: string,
  sessionCookieValue: string | undefined,
  deps: AdminHandlerDeps = {}
): Promise<Response> {
  const env = deps.env ?? process.env;
  const nowMs = deps.nowMs ?? Date.now();

  if (!isCorrectionsAdminEnabled(env)) {
    return createJsonResponse({ status: 'error', error: 'not_found' }, 404);
  }

  if (!verifyAdminSessionToken(sessionCookieValue, env, nowMs)) {
    return createJsonResponse({ status: 'error', error: 'unauthorized' }, 401);
  }

  if (!isValidUuid(id)) {
    return createJsonResponse({ status: 'error', error: 'invalid_id' }, 400);
  }

  const repo = resolveRepository(deps, env);
  if (!repo) {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }

  const targetRes = await repo.findCorrectionById(id);
  if (!targetRes.ok) {
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }
  if (!targetRes.data) {
    return createJsonResponse({ status: 'error', error: 'not_found' }, 404);
  }
  if (targetRes.data.status !== 'approved') {
    return createJsonResponse({ status: 'error', error: 'not_approved' }, 409);
  }

  const revokeRes = await repo.revokeApprovedCorrection(id);
  if (!revokeRes.ok) {
    if (revokeRes.reason === 'conflict') {
      return createJsonResponse(
        { status: 'error', error: 'not_approved' },
        409
      );
    }
    return createJsonResponse(
      { status: 'error', error: 'storage_unavailable' },
      503
    );
  }

  deps.onRevoked?.();

  return createJsonResponse(
    {
      status: 'revoked',
      id: revokeRes.data.id,
      revoked_at: formatJstIso(revokeRes.data.revoked_at ?? new Date(nowMs)),
      revoked_by: revokeRes.data.revoked_by ?? 'admin',
    },
    200
  );
}
