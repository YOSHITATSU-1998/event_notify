import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import {
  ADMIN_CORRECTIONS_COOKIE_NAME,
  verifyAdminSessionToken,
} from '@/lib/eventCorrections/auth';
import {
  EVENT_CORRECTIONS_IS_SHADOW_MODE,
  isCorrectionsAdminEnabled,
} from '@/lib/eventCorrections/config';
import { CorrectionsLoginForm } from './CorrectionsLoginForm';
import { CorrectionsManager } from './CorrectionsManager';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'イベント補正管理',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function EventCorrectionsAdminPage() {
  if (!isCorrectionsAdminEnabled()) {
    notFound();
  }

  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(ADMIN_CORRECTIONS_COOKIE_NAME)?.value;
  const isAuthenticated = verifyAdminSessionToken(sessionToken);

  if (!isAuthenticated) {
    return <CorrectionsLoginForm />;
  }

  return <CorrectionsManager initialShadowMode={EVENT_CORRECTIONS_IS_SHADOW_MODE} />;
}
