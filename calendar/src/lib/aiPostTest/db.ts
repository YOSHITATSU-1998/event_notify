import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  AI_POST_TEST_MAX_RECEIPTS,
  type AiPostTestEnv,
  getSupabaseServerConfig,
} from './config';
import type { AiPostTestPayload, AiPostTestReceiptRow } from './types';

const TABLE_NAME = 'ai_post_test_receipts';
const DEFAULT_TIMEOUT_MS = 8000;

export type InsertReceiptResult =
  | { ok: true; test_id: string; received_at: string }
  | { ok: false; reason: 'duplicate' | 'storage_error' };

export type FetchReceiptsResult =
  | { ok: true; receipts: AiPostTestReceiptRow[] }
  | { ok: false; reason: 'storage_error' };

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
  env: AiPostTestEnv = process.env,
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

/**
 * 受信レコードを専用テーブルへINSERTする。
 * 主キー重複（23505）は最初の記録を維持したまま duplicate を返す。
 */
export async function insertAiPostTestReceipt(
  payload: AiPostTestPayload,
  env: AiPostTestEnv = process.env
): Promise<InsertReceiptResult> {
  const client = createServerSupabaseClient(env);
  if (!client) {
    console.error('[ai-post-test] Server Supabase configuration is missing');
    return { ok: false, reason: 'storage_error' };
  }

  try {
    const { data, error } = await client
      .from(TABLE_NAME)
      .insert({
        test_id: payload.test_id,
        payload,
      })
      .select('test_id, received_at')
      .single();

    if (error) {
      if (error.code === '23505') {
        return { ok: false, reason: 'duplicate' };
      }
      console.error('[ai-post-test] Failed to insert receipt:', error.code || 'unknown');
      return { ok: false, reason: 'storage_error' };
    }

    if (!data || typeof data.test_id !== 'string' || typeof data.received_at !== 'string') {
      console.error('[ai-post-test] Unexpected empty insert response');
      return { ok: false, reason: 'storage_error' };
    }

    return {
      ok: true,
      test_id: data.test_id,
      received_at: data.received_at,
    };
  } catch {
    console.error('[ai-post-test] Exception while inserting receipt');
    return { ok: false, reason: 'storage_error' };
  }
}

/**
 * 最新50件の受信履歴を受信日時の降順で取得する。
 */
export async function fetchLatestAiPostTestReceipts(
  limit: number = AI_POST_TEST_MAX_RECEIPTS,
  env: AiPostTestEnv = process.env
): Promise<FetchReceiptsResult> {
  const client = createServerSupabaseClient(env);
  if (!client) {
    console.error('[ai-post-test] Server Supabase configuration is missing');
    return { ok: false, reason: 'storage_error' };
  }

  try {
    const { data, error } = await client
      .from(TABLE_NAME)
      .select('test_id, received_at, payload')
      .order('received_at', { ascending: false })
      .limit(limit);

    if (error || !Array.isArray(data)) {
      console.error('[ai-post-test] Failed to fetch receipts:', error?.code || 'unknown');
      return { ok: false, reason: 'storage_error' };
    }

    return {
      ok: true,
      receipts: data as AiPostTestReceiptRow[],
    };
  } catch {
    console.error('[ai-post-test] Exception while fetching receipts');
    return { ok: false, reason: 'storage_error' };
  }
}
