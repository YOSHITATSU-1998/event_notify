import type { MetadataRoute } from 'next';

const BASE_URL = 'https://www.fukuoka-events-calendar.com';

/**
 * 公開コンテンツおよび noindex 判定対象（/portal/flyer 等）のクロールは許可し、
 * 管理画面・API・Proxy 内部リライト用の日付別ルートのみを Disallow とする。
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/admin/', '/calendar/day/', '/portal/day/'],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
