import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '../globals.css';
import { RootHtmlShell } from '@/components/RootHtmlShell';
import { SITE_BASE_METADATA } from '@/lib/siteMetadata';

export const metadata: Metadata = SITE_BASE_METADATA;

export default function NoAdsRootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return <RootHtmlShell includeAdSenseScript={false}>{children}</RootHtmlShell>;
}
