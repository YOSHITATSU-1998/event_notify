import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_CORRECTIONS_COOKIE_NAME,
  buildAdminSessionCookieOptions,
  createAdminSessionToken,
  verifyAdminPassword,
} from '@/lib/eventCorrections/auth';
import { isCorrectionsAdminEnabled } from '@/lib/eventCorrections/config';
import { isJsonContentType } from '@/lib/eventCorrections/validation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function jsonNoStore(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: NextRequest) {
  if (!isCorrectionsAdminEnabled()) {
    return jsonNoStore({ status: 'error', error: 'not_found' }, 404);
  }

  if (!isJsonContentType(request.headers.get('content-type'))) {
    return jsonNoStore(
      { status: 'error', error: 'unsupported_media_type' },
      415
    );
  }

  let password = '';
  try {
    const body = (await request.json()) as { password?: unknown };
    if (typeof body?.password !== 'string') {
      return jsonNoStore({ status: 'error', error: 'invalid_request' }, 400);
    }
    password = body.password;
  } catch {
    return jsonNoStore({ status: 'error', error: 'invalid_json' }, 400);
  }

  const verified = verifyAdminPassword(password);
  if (!verified.ok) {
    return jsonNoStore(
      { status: 'error', error: verified.error },
      verified.status
    );
  }

  const sessionToken = createAdminSessionToken();
  if (!sessionToken) {
    return jsonNoStore(
      { status: 'error', error: 'session_not_configured' },
      503
    );
  }

  const response = jsonNoStore({ status: 'ok' }, 200);
  response.cookies.set(
    ADMIN_CORRECTIONS_COOKIE_NAME,
    sessionToken,
    buildAdminSessionCookieOptions()
  );
  return response;
}

export async function DELETE() {
  if (!isCorrectionsAdminEnabled()) {
    return jsonNoStore({ status: 'error', error: 'not_found' }, 404);
  }

  const response = jsonNoStore({ status: 'ok' }, 200);
  response.cookies.set(ADMIN_CORRECTIONS_COOKIE_NAME, '', {
    ...buildAdminSessionCookieOptions(),
    maxAge: 0,
  });
  return response;
}
