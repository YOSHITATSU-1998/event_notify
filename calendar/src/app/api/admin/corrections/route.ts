import { NextRequest } from 'next/server';
import { ADMIN_CORRECTIONS_COOKIE_NAME } from '@/lib/eventCorrections/auth';
import { handleAdminCorrectionsGet } from '@/lib/eventCorrections/adminHandlers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const sessionCookie = request.cookies.get(ADMIN_CORRECTIONS_COOKIE_NAME)?.value;
  return handleAdminCorrectionsGet(request, sessionCookie);
}
