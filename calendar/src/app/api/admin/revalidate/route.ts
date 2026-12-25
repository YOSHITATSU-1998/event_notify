import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_CORRECTIONS_COOKIE_NAME,
  verifyAdminPassword,
  verifyAdminSessionToken,
} from '@/lib/eventCorrections/auth';
import { isJsonContentType } from '@/lib/eventCorrections/validation';
import {
  revalidatePublicPages,
  type RevalidateScope,
} from '@/lib/revalidatePublicCache';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ALLOWED_SCOPES = new Set<RevalidateScope>(['events', 'notices', 'all']);

function jsonNoStore(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: NextRequest) {
  if (!isJsonContentType(request.headers.get('content-type'))) {
    return jsonNoStore(
      { status: 'error', error: 'unsupported_media_type' },
      415
    );
  }

  let password: string | null = null;
  let scope: RevalidateScope = 'all';
  try {
    const body = (await request.json()) as {
      password?: unknown;
      scope?: unknown;
    };
    if (typeof body?.password === 'string') {
      password = body.password;
    }
    if (
      typeof body?.scope === 'string' &&
      ALLOWED_SCOPES.has(body.scope as RevalidateScope)
    ) {
      scope = body.scope as RevalidateScope;
    }
  } catch {
    return jsonNoStore({ status: 'error', error: 'invalid_json' }, 400);
  }

  const sessionCookie = request.cookies.get(ADMIN_CORRECTIONS_COOKIE_NAME)?.value;
  const hasValidSession = verifyAdminSessionToken(sessionCookie);

  if (!hasValidSession) {
    if (password === null) {
      return jsonNoStore({ status: 'error', error: 'unauthorized' }, 401);
    }
    const verified = verifyAdminPassword(password);
    if (!verified.ok) {
      return jsonNoStore(
        { status: 'error', error: verified.error },
        verified.status
      );
    }
  }

  revalidatePublicPages(scope);
  return jsonNoStore({ status: 'revalidated', scope }, 200);
}
