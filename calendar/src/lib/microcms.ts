import { cache } from 'react';
import { createClient } from 'microcms-js-sdk';
import type { BlogPost, BlogResponse } from '@/types/blog';

const serviceDomain = process.env.MICROCMS_SERVICE_DOMAIN;
const apiKey = process.env.MICROCMS_API_KEY;

if (!serviceDomain) {
  console.warn('MICROCMS_SERVICE_DOMAIN is not set in env variables. Using dummy fallback.');
}
if (!apiKey) {
  console.warn('MICROCMS_API_KEY is not set in env variables. Using dummy fallback.');
}

// createClient requires both parameters. During build time in Vercel before env vars are configured,
// we must provide dummy fallbacks so it doesn't throw and crash the build.
export const client = createClient({
  serviceDomain: serviceDomain || 'dummy',
  apiKey: apiKey || 'dummy',
});

const BLOG_PAGE_LIMIT = 100;

/**
 * microCMS の blog エンドポイントから公開記事をページングで全件取得する。
 * totalCount に達するまで offset を進めて重複IDを除外するため、
 * 記事数が10件・100件を超えても一覧・詳細・sitemap から欠落しない。
 */
export async function fetchAllBlogPosts(): Promise<{
  contents: BlogPost[];
  totalCount: number;
}> {
  const allPosts: BlogPost[] = [];
  const seenIds = new Set<string>();
  let offset = 0;
  let totalCount = 0;

  while (true) {
    const data = await client.get<BlogResponse>({
      endpoint: 'blog',
      queries: {
        orders: '-publishedAt',
        limit: BLOG_PAGE_LIMIT,
        offset,
      },
    });

    totalCount = data.totalCount;
    if (!Array.isArray(data.contents) || data.contents.length === 0) {
      break;
    }

    for (const post of data.contents) {
      if (!seenIds.has(post.id)) {
        seenIds.add(post.id);
        allPosts.push(post);
      }
    }

    offset += data.contents.length;
    if (offset >= totalCount || data.contents.length < BLOG_PAGE_LIMIT) {
      break;
    }
  }

  return {
    contents: allPosts,
    totalCount,
  };
}

/**
 * 同一リクエスト内の generateMetadata とページ本体で重複フェッチを防ぐためのキャッシュ付き取得。
 */
export const fetchBlogPostById = cache(async (id: string): Promise<BlogPost | null> => {
  try {
    return await client.get<BlogPost>({
      endpoint: 'blog',
      contentId: id,
    });
  } catch (error) {
    console.error(`Failed to fetch blog post ID: ${id}`, error);
    return null;
  }
});
