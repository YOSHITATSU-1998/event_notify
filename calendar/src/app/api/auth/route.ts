import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_CORRECTIONS_COOKIE_NAME,
  buildAdminSessionCookieOptions,
  createAdminSessionToken,
  verifyAdminPassword,
} from '@/lib/eventCorrections/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function jsonNoStore(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { password?: unknown };
    if (typeof body?.password !== 'string') {
      return jsonNoStore(
        { success: false, message: 'パスワードを入力してください' },
        400
      );
    }

    const verified = verifyAdminPassword(body.password);
    if (!verified.ok) {
      if (verified.status === 503) {
        console.error('[auth] ADMIN_PASSWORD not set in environment variables');
        return jsonNoStore(
          { success: false, message: 'サーバー設定エラー' },
          500
        );
      }
      return jsonNoStore(
        { success: false, message: 'パスワードが正しくありません' },
        401
      );
    }

    const sessionToken = createAdminSessionToken();
    if (!sessionToken) {
      console.error(
        '[auth] EVENT_CORRECTIONS_ADMIN_SESSION_SECRET not set or too short'
      );
      return jsonNoStore(
        { success: false, message: 'サーバーのセッション設定が未完了です' },
        503
      );
    }

    const response = jsonNoStore({ success: true }, 200);
    response.cookies.set(
      ADMIN_CORRECTIONS_COOKIE_NAME,
      sessionToken,
      buildAdminSessionCookieOptions()
    );
    return response;
  } catch {
    return jsonNoStore(
      { success: false, message: '認証処理でエラーが発生しました' },
      500
    );
  }
}

export async function DELETE() {
  const response = jsonNoStore({ success: true }, 200);
  response.cookies.set(ADMIN_CORRECTIONS_COOKIE_NAME, '', {
    ...buildAdminSessionCookieOptions(),
    maxAge: 0,
  });
  return response;
}
