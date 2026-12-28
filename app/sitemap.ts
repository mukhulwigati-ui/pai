import type { MetadataRoute } from 'next';
import { getPages, getPosts } from '../lib/blogger';
import { getSitemapPosts } from '../lib/blogger-sitemap';
import { CATEGORY_LABELS, SITE_URL, categoryPath, staticPath, validDate } from '../lib/seo';

export const dynamic = "force-dynamic";

// Next's sitemap contains only real canonical public routes; dates neither
// invent an update nor reset to the current time on every request.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [posts, recent, pages] = await Promise.all([
    getSitemapPosts(), getPosts(), getPages(),
  ]);
  const entries = new Map<string, MetadataRoute.Sitemap[number]>();
  const add = (path: string, date?: string) => {
    const url = new URL(path, SITE_URL).href;
    entries.set(url, { url, ...(date ? { lastModified: date } : {}) });
  };

  add('/');
  if (recent.length) add('/popular');

  // List the actual current categories, not arbitrary thin or empty pages.
  for (const label of CATEGORY_LABELS) {
    if (recent.some(post => post.labels.includes(label))) add(categoryPath(label));
  }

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
