import type { MetadataRoute } from 'next';
import { getPages } from '../lib/blogger';
import { getPopulatedCategories } from '../lib/blogger-categories';
import { getSitemapPosts } from '../lib/blogger-sitemap';
import { SITE_URL, categoryPath, staticPath, validDate } from '../lib/seo';

export const dynamic = "force-dynamic";

// Next's sitemap contains only real canonical public routes; dates neither
// invent an update nor reset to the current time on every request.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [posts, categories, pages] = await Promise.all([
    getSitemapPosts(), getPopulatedCategories(), getPages(),
  ]);
  const entries = new Map<string, MetadataRoute.Sitemap[number]>();
  const add = (path: string, date?: string) => {
    const url = new URL(path, SITE_URL).href;
    entries.set(url, { url, ...(date ? { lastModified: date } : {}) });
  };

  add('/');
  if (posts.length) add('/popular');

  // List the actual current categories, not arbitrary thin or empty pages.
  for (const label of categories) add(categoryPath(label));

  for (const page of pages) {
    try {
      const pathname = new URL(page.url).pathname;
      const match = pathname.match(/^\/p\/([^/]+)$/);
      if (match) add(staticPath(decodeURIComponent(match[1])), validDate(page.published));
    } catch {
      // Malformed Blogger URL: never expose an invalid or non-public route.
    }
  }

  for (const post of posts) {
    try {
      const pathname = new URL(post.url).pathname;
      if (/^\/\d{4}\/\d{2}\/[^/]+$/.test(pathname)) {
        add(pathname, validDate(post.updated) || validDate(post.published));
      }
    } catch {
      // Skip malformed article URLs.
    }
  }
  return Array.from(entries.values());
}
