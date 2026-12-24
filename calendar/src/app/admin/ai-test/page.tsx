import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import {
  ADMIN_SESSION_COOKIE_NAME,
  verifyAdminSessionToken,
} from '@/lib/aiPostTest/adminSession';
import { isAiPostTestEnabled } from '@/lib/aiPostTest/config';
import { AdminLoginForm } from './AdminLoginForm';
import { AiTestMonitor } from './AiTestMonitor';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'AI通信試験モニター',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AiTestAdminPage() {
  if (!isAiPostTestEnabled()) {
    notFound();
  }

  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(ADMIN_SESSION_COOKIE_NAME)?.value;
  const isAuthenticated = verifyAdminSessionToken(sessionToken);

  if (!isAuthenticated) {
    return <AdminLoginForm />;
  }

  return <AiTestMonitor />;
}
