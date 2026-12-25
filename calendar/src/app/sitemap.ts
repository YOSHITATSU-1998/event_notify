import type { MetadataRoute } from 'next';
import { fetchAllBlogPosts } from '@/lib/microcms';

const BASE_URL = 'https://www.fukuoka-events-calendar.com';

export const revalidate = 60;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let blogEntries: MetadataRoute.Sitemap = [];
  let latestBlogModified: Date | undefined;

  try {
    const { contents } = await fetchAllBlogPosts();
    blogEntries = contents.map((post) => {
      const updated = post.revisedAt || post.updatedAt || post.publishedAt || post.createdAt;
      const lastModified = updated ? new Date(updated) : undefined;
      return {
        url: `${BASE_URL}/blog/${post.id}`,
        ...(lastModified && !Number.isNaN(lastModified.getTime())
          ? { lastModified }
          : {}),
        changeFrequency: 'monthly' as const,
        priority: 0.7,
      };
    });

    const firstValid = blogEntries[0]?.lastModified;
    if (firstValid instanceof Date) {
      latestBlogModified = firstValid;
    }
  } catch (error) {
    console.error('[sitemap] Failed to fetch blog posts from microCMS:', error);
  }

  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: `${BASE_URL}/`,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${BASE_URL}/portal`,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/blog`,
      ...(latestBlogModified ? { lastModified: latestBlogModified } : {}),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/about`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/business`,
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/help/guide`,
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/help/install`,
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${BASE_URL}/help`,
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${BASE_URL}/privacy-policy`,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${BASE_URL}/contact`,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ];

  return [...staticEntries, ...blogEntries];
}
