import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { type EventCorrectionsEnv, getSupabaseServerConfig } from './config';
import { normalizeDbTime } from './time';
import type {
  AdminFilterStatus,
  AdminSortOrder,
  AdminStatusCounts,
  CorrectionRow,
  CorrectionStatus,
  EventOriginRow,
  ReviewDecision,
} from './types';

const EVENTS_TABLE = 'events';
const CORRECTIONS_TABLE = 'event_corrections';
const DEFAULT_TIMEOUT_MS = 8000;

export type RepoResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: 'storage_error' };

export type InsertPendingResult =
  | { ok: true; data: CorrectionRow }
  | { ok: false; reason: 'unique_violation' | 'storage_error' };

export type TransitionResult =
  | { ok: true; data: CorrectionRow }
  | { ok: false; reason: 'conflict' | 'storage_error' };

export type InsertPendingParams = {
  data_hash: string;
  snapshot_date: string;
  snapshot_venue: string;
  snapshot_title: string;
  original_time: string | null;
  corrected_time: string;
  reason: string;
  source_url: string;
  requested_by: string;
};

export type TransitionPendingParams = {
  id: string;
  decision: ReviewDecision;
  review_comment: string;
  reviewed_by: string;
};

export interface EventCorrectionsRepository {
  findAutoEventsByDate(date: string): Promise<RepoResult<EventOriginRow[]>>;
  findEventsByDataHashes(dataHashes: string[]): Promise<RepoResult<EventOriginRow[]>>;
  findAutoEventByDataHash(dataHash: string): Promise<RepoResult<EventOriginRow | null>>;
  findCorrectionsByDataHashes(dataHashes: string[]): Promise<RepoResult<CorrectionRow[]>>;
  findCorrectionsByDataHash(dataHash: string): Promise<RepoResult<CorrectionRow[]>>;
  countRequestsCreatedInRange(
    startUtcIso: string,
    endUtcIso: string
  ): Promise<RepoResult<number>>;
  insertPendingCorrection(params: InsertPendingParams): Promise<InsertPendingResult>;
  findPendingCorrectionsFromDate(
    todayJst: string,
    limit: number
  ): Promise<RepoResult<CorrectionRow[]>>;
  findCorrectionById(id: string): Promise<RepoResult<CorrectionRow | null>>;
  transitionPendingCorrection(
    params: TransitionPendingParams
  ): Promise<TransitionResult>;
  listAdminCorrections(
    status: AdminFilterStatus,
    sort: AdminSortOrder,
    limit: number
  ): Promise<RepoResult<CorrectionRow[]>>;
  countCorrectionsByStatus(): Promise<RepoResult<AdminStatusCounts>>;
  revokeApprovedCorrection(id: string): Promise<TransitionResult>;
}

function createNoStoreFetch(timeoutMs: number): typeof fetch {
  return (input, init) => {
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal
      ? AbortSignal.any([init.signal, timeoutSignal])
      : timeoutSignal;

    return fetch(input, {
      ...init,
      cache: 'no-store',
      signal,
    });
  };
}

function createServerSupabaseClient(
  env: EventCorrectionsEnv = process.env,
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): SupabaseClient | null {
  const config = getSupabaseServerConfig(env);
  if (!config) {
    return null;
  }

  return createClient(config.url, config.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      fetch: createNoStoreFetch(timeoutMs),
    },
  });
}

function normalizeEventRow(row: Record<string, unknown>): EventOriginRow {
  return {
    data_hash: String(row.data_hash ?? ''),
    date: String(row.date ?? ''),
    time: normalizeDbTime(row.time),
    title: String(row.title ?? ''),
    venue: String(row.venue ?? ''),
    source_url: typeof row.source_url === 'string' ? row.source_url : null,
    event_type: typeof row.event_type === 'string' ? row.event_type : null,
  };
}

function normalizeCorrectionRow(row: Record<string, unknown>): CorrectionRow {
  return {
    id: String(row.id ?? ''),
    data_hash: String(row.data_hash ?? ''),
    snapshot_date: String(row.snapshot_date ?? ''),
    snapshot_venue: String(row.snapshot_venue ?? ''),
    snapshot_title: String(row.snapshot_title ?? ''),
    original_time: normalizeDbTime(row.original_time),
    corrected_time: normalizeDbTime(row.corrected_time) ?? '',
    reason: String(row.reason ?? ''),
    source_url: String(row.source_url ?? ''),
    status: String(row.status ?? 'pending') as CorrectionStatus,
    requested_by: String(row.requested_by ?? 'gpt_auditor'),
    review_comment:
      typeof row.review_comment === 'string' ? row.review_comment : null,
    reviewed_by: typeof row.reviewed_by === 'string' ? row.reviewed_by : null,
    created_at: String(row.created_at ?? ''),
    reviewed_at: typeof row.reviewed_at === 'string' ? row.reviewed_at : null,
    revoked_at: typeof row.revoked_at === 'string' ? row.revoked_at : null,
    revoked_by: typeof row.revoked_by === 'string' ? row.revoked_by : null,
  };
}

export function createSupabaseCorrectionsRepository(
  env: EventCorrectionsEnv = process.env
): EventCorrectionsRepository | null {
  const client = createServerSupabaseClient(env);
  if (!client) {
    return null;
  }

  const CORRECTION_COLUMNS =
    'id, data_hash, snapshot_date, snapshot_venue, snapshot_title, original_time, corrected_time, reason, source_url, status, requested_by, review_comment, reviewed_by, created_at, reviewed_at, revoked_at, revoked_by';

  const EVENT_COLUMNS =
    'data_hash, date, time, title, venue, source_url, event_type';

  return {
    async findAutoEventsByDate(date) {
      try {
        const { data, error } = await client
          .from(EVENTS_TABLE)
          .select(EVENT_COLUMNS)
          .eq('date', date)
          .eq('event_type', 'auto')
          .order('time', { ascending: true, nullsFirst: false });

        if (error || !Array.isArray(data)) {
          console.error('[event-corrections] findAutoEventsByDate failed:', error?.code || 'unknown');
          return { ok: false, reason: 'storage_error' };
        }
        return {
          ok: true,
          data: data.map((row) => normalizeEventRow(row as Record<string, unknown>)),
        };
      } catch {
        console.error('[event-corrections] findAutoEventsByDate exception');
        return { ok: false, reason: 'storage_error' };
      }
    },

    async findEventsByDataHashes(dataHashes) {
      if (dataHashes.length === 0) {
        return { ok: true, data: [] };
      }
      try {
        const { data, error } = await client
          .from(EVENTS_TABLE)
          .select(EVENT_COLUMNS)
          .in('data_hash', dataHashes);

        if (error || !Array.isArray(data)) {
          console.error('[event-corrections] findEventsByDataHashes failed:', error?.code || 'unknown');
          return { ok: false, reason: 'storage_error' };
        }
        return {
          ok: true,
          data: data.map((row) => normalizeEventRow(row as Record<string, unknown>)),
        };
      } catch {
        console.error('[event-corrections] findEventsByDataHashes exception');
        return { ok: false, reason: 'storage_error' };
      }
    },

    async findAutoEventByDataHash(dataHash) {
      try {
        const { data, error } = await client
          .from(EVENTS_TABLE)
          .select(EVENT_COLUMNS)
          .eq('data_hash', dataHash)
          .eq('event_type', 'auto')
          .maybeSingle();

        if (error) {
          console.error('[event-corrections] findAutoEventByDataHash failed:', error.code || 'unknown');
          return { ok: false, reason: 'storage_error' };
        }
        if (!data) {
          return { ok: true, data: null };
        }
        return { ok: true, data: normalizeEventRow(data as Record<string, unknown>) };
      } catch {
        console.error('[event-corrections] findAutoEventByDataHash exception');
        return { ok: false, reason: 'storage_error' };
      }
    },

    async findCorrectionsByDataHashes(dataHashes) {
      if (dataHashes.length === 0) {
        return { ok: true, data: [] };
      }
      try {
        const { data, error } = await client
          .from(CORRECTIONS_TABLE)
          .select(CORRECTION_COLUMNS)
          .in('data_hash', dataHashes)
          .order('created_at', { ascending: false });

        if (error || !Array.isArray(data)) {
          console.error('[event-corrections] findCorrectionsByDataHashes failed:', error?.code || 'unknown');
          return { ok: false, reason: 'storage_error' };
        }
        return {
          ok: true,
          data: data.map((row) =>
            normalizeCorrectionRow(row as Record<string, unknown>)
          ),
        };
      } catch {
        console.error('[event-corrections] findCorrectionsByDataHashes exception');
        return { ok: false, reason: 'storage_error' };
      }
    },

    async findCorrectionsByDataHash(dataHash) {
      try {
        const { data, error } = await client
          .from(CORRECTIONS_TABLE)
          .select(CORRECTION_COLUMNS)
          .eq('data_hash', dataHash)
          .order('created_at', { ascending: false });

        if (error || !Array.isArray(data)) {
          console.error('[event-corrections] findCorrectionsByDataHash failed:', error?.code || 'unknown');
          return { ok: false, reason: 'storage_error' };
        }
        return {
          ok: true,
          data: data.map((row) =>
            normalizeCorrectionRow(row as Record<string, unknown>)
          ),
        };
      } catch {
        console.error('[event-corrections] findCorrectionsByDataHash exception');
        return { ok: false, reason: 'storage_error' };
      }
    },

    async countRequestsCreatedInRange(startUtcIso, endUtcIso) {
      try {
        const { count, error } = await client
          .from(CORRECTIONS_TABLE)
          .select('id', { count: 'exact', head: true })
          .gte('created_at', startUtcIso)
          .lt('created_at', endUtcIso);

        if (error || typeof count !== 'number') {
          console.error('[event-corrections] countRequestsCreatedInRange failed:', error?.code || 'unknown');
          return { ok: false, reason: 'storage_error' };
        }
        return { ok: true, data: count };
      } catch {
        console.error('[event-corrections] countRequestsCreatedInRange exception');
        return { ok: false, reason: 'storage_error' };
      }
    },

    async insertPendingCorrection(params) {
      try {
        const { data, error } = await client
          .from(CORRECTIONS_TABLE)
          .insert({
            data_hash: params.data_hash,
            snapshot_date: params.snapshot_date,
            snapshot_venue: params.snapshot_venue,
            snapshot_title: params.snapshot_title,
            original_time: params.original_time,
            corrected_time: params.corrected_time,
            reason: params.reason,
            source_url: params.source_url,
            status: 'pending',
            requested_by: params.requested_by,
          })
          .select(CORRECTION_COLUMNS)
          .single();

        if (error) {
          if (error.code === '23505') {
            return { ok: false, reason: 'unique_violation' };
          }
          console.error('[event-corrections] insertPendingCorrection failed:', error.code || 'unknown');
          return { ok: false, reason: 'storage_error' };
        }
        if (!data) {
          return { ok: false, reason: 'storage_error' };
        }
        return {
          ok: true,
          data: normalizeCorrectionRow(data as Record<string, unknown>),
        };
      } catch {
        console.error('[event-corrections] insertPendingCorrection exception');
        return { ok: false, reason: 'storage_error' };
      }
    },

    async findPendingCorrectionsFromDate(todayJst, limit) {
      try {
        const { data, error } = await client
          .from(CORRECTIONS_TABLE)
          .select(CORRECTION_COLUMNS)
          .eq('status', 'pending')
          .gte('snapshot_date', todayJst)
          .order('created_at', { ascending: true })
          .limit(limit);

        if (error || !Array.isArray(data)) {
          console.error('[event-corrections] findPendingCorrectionsFromDate failed:', error?.code || 'unknown');
          return { ok: false, reason: 'storage_error' };
        }
        return {
          ok: true,
          data: data.map((row) =>
            normalizeCorrectionRow(row as Record<string, unknown>)
          ),
        };
      } catch {
        console.error('[event-corrections] findPendingCorrectionsFromDate exception');
        return { ok: false, reason: 'storage_error' };
      }
    },

    async findCorrectionById(id) {
      try {
        const { data, error } = await client
          .from(CORRECTIONS_TABLE)
          .select(CORRECTION_COLUMNS)
          .eq('id', id)
          .maybeSingle();

        if (error) {
          console.error('[event-corrections] findCorrectionById failed:', error.code || 'unknown');
          return { ok: false, reason: 'storage_error' };
        }
        if (!data) {
          return { ok: true, data: null };
        }
        return {
          ok: true,
          data: normalizeCorrectionRow(data as Record<string, unknown>),
        };
      } catch {
        console.error('[event-corrections] findCorrectionById exception');
        return { ok: false, reason: 'storage_error' };
      }
    },

    async transitionPendingCorrection(params) {
      try {
        const { data, error } = await client
          .from(CORRECTIONS_TABLE)
          .update({
            status: params.decision,
            review_comment: params.review_comment,
            reviewed_by: params.reviewed_by,
            reviewed_at: new Date().toISOString(),
          })
          .eq('id', params.id)
          .eq('status', 'pending')
          .select(CORRECTION_COLUMNS)
          .maybeSingle();

        if (error) {
          if (error.code === '23505') {
            return { ok: false, reason: 'conflict' };
          }
          console.error('[event-corrections] transitionPendingCorrection failed:', error.code || 'unknown');
          return { ok: false, reason: 'storage_error' };
        }
        if (!data) {
          return { ok: false, reason: 'conflict' };
        }
        return {
          ok: true,
          data: normalizeCorrectionRow(data as Record<string, unknown>),
        };
      } catch {
        console.error('[event-corrections] transitionPendingCorrection exception');
        return { ok: false, reason: 'storage_error' };
      }
    },

    async listAdminCorrections(status, sort, limit) {
      try {
        let query = client.from(CORRECTIONS_TABLE).select(CORRECTION_COLUMNS);

        // 状態フィルタをDB側で件数制限(limit)より先に適用する
        if (status !== 'all') {
          query = query.eq('status', status);
        }

        if (sort === 'date_asc') {
          query = query
            .order('snapshot_date', { ascending: true })
            .order('created_at', { ascending: false });
        } else {
          query = query.order('created_at', { ascending: false });
        }

        const { data, error } = await query.limit(limit);

        if (error || !Array.isArray(data)) {
          console.error('[event-corrections] listAdminCorrections failed:', error?.code || 'unknown');
          return { ok: false, reason: 'storage_error' };
        }
        return {
          ok: true,
          data: data.map((row) =>
            normalizeCorrectionRow(row as Record<string, unknown>)
          ),
        };
      } catch {
        console.error('[event-corrections] listAdminCorrections exception');
        return { ok: false, reason: 'storage_error' };
      }
    },

    async countCorrectionsByStatus() {
      try {
        const statuses: CorrectionStatus[] = [
          'pending',
          'approved',
          'rejected',
          'revoked',
        ];
        const results = await Promise.all(
          statuses.map(async (st) => {
            const { count, error } = await client
              .from(CORRECTIONS_TABLE)
              .select('id', { count: 'exact', head: true })
              .eq('status', st);
            return { st, count, error };
          })
        );

        const counts: AdminStatusCounts = {
          all: 0,
          pending: 0,
          approved: 0,
          rejected: 0,
          revoked: 0,
        };

        for (const r of results) {
          if (r.error || typeof r.count !== 'number') {
            console.error('[event-corrections] countCorrectionsByStatus failed:', r.error?.code || 'unknown');
            return { ok: false, reason: 'storage_error' };
          }
          counts[r.st] = r.count;
          counts.all += r.count;
        }

        return { ok: true, data: counts };
      } catch {
        console.error('[event-corrections] countCorrectionsByStatus exception');
        return { ok: false, reason: 'storage_error' };
      }
    },

    async revokeApprovedCorrection(id) {
      try {
        const { data, error } = await client
          .from(CORRECTIONS_TABLE)
          .update({
            status: 'revoked',
            revoked_at: new Date().toISOString(),
            revoked_by: 'admin',
          })
          .eq('id', id)
          .eq('status', 'approved')
          .select(CORRECTION_COLUMNS)
          .maybeSingle();

        if (error) {
          console.error('[event-corrections] revokeApprovedCorrection failed:', error.code || 'unknown');
          return { ok: false, reason: 'storage_error' };
        }
        if (!data) {
          return { ok: false, reason: 'conflict' };
        }
        return {
          ok: true,
          data: normalizeCorrectionRow(data as Record<string, unknown>),
        };
      } catch {
        console.error('[event-corrections] revokeApprovedCorrection exception');
        return { ok: false, reason: 'storage_error' };
      }
    },
  };
}
