import { NextRequest } from 'next/server';
import { ADMIN_SESSION_COOKIE_NAME } from '@/lib/aiPostTest/adminSession';
import { handleAdminReceiptsGet } from '@/lib/aiPostTest/handlers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const sessionCookie = request.cookies.get(ADMIN_SESSION_COOKIE_NAME)?.value;
  return handleAdminReceiptsGet(sessionCookie);
}
