import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '掲示用A4案内チラシ（印刷用）',
  robots: {
    index: false,
    follow: true,
  },
};

export default function FlyerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
