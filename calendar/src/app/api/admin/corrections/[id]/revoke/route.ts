import { NextRequest } from 'next/server';
import { ADMIN_CORRECTIONS_COOKIE_NAME } from '@/lib/eventCorrections/auth';
import { handleAdminCorrectionRevokePost } from '@/lib/eventCorrections/adminHandlers';
import { revalidatePublicPages } from '@/lib/revalidatePublicCache';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const sessionCookie = request.cookies.get(ADMIN_CORRECTIONS_COOKIE_NAME)?.value;
  return handleAdminCorrectionRevokePost(id, sessionCookie, {
    onRevoked: () => revalidatePublicPages('events'),
  });
}
