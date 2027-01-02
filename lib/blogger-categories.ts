// Separate from lib/blogger.ts, which the existing Cloudflare build replaces
// with a keyless public Blogger feed adapter. Category queries stay bounded:
// one summary entry for the global label catalog; ten entries per category page.
import { cache } from 'react';
import { CATEGORY_LABELS } from './seo';

const PUBLIC_BLOG_ID = '9179233071004791783';
export const CATEGORY_PAGE_SIZE = 10;
const ARTICLE_LOOKUP_LIMIT = 1000; // same horizon as the Cloudflare article adapter

type AtomText = { $t?: string };
type AtomCategory = { term?: string };
type CategoryEntry = {
  id?: AtomText;
  title?: AtomText;
  published?: AtomText;
  content?: AtomText;
  link?: { rel?: string; href?: string }[];
  category?: AtomCategory[];
  'media$thumbnail'?: { url?: string };
};
type PublicFeed = {
  category?: AtomCategory[];
  entry?: CategoryEntry[];
  'openSearch$totalResults'?: AtomText;
};

function feedUrl(kind: 'summary' | 'default', max: number, label?: string, start?: number) {
  const blogId = process.env.BLOGGER_BLOG_ID || process.env.BLOG_ID || PUBLIC_BLOG_ID;
  const url = new URL(`https://www.blogger.com/feeds/${encodeURIComponent(blogId)}/posts/${kind}${label === undefined ? '' : '/-/' + encodeURIComponent(label)}`);
  url.searchParams.set('alt', 'json');
  url.searchParams.set('max-results', String(max));
  if (start !== undefined) url.searchParams.set('start-index', String(start));
  return url;
}

async function readFeed(url: URL): Promise<PublicFeed> {
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Kategori Blogger gagal (HTTP ${response.status}).`);
  const result = await response.json() as { feed?: PublicFeed };
  if (!result.feed) throw new Error('Respons kategori Blogger tidak valid.');
  return result.feed;
}

let categoryCache: { expires: number; blogId: string; categories: string[] } | undefined;
export const getPopulatedCategories = cache(async (): Promise<string[]> => {
  const blogId = process.env.BLOGGER_BLOG_ID || process.env.BLOG_ID || PUBLIC_BLOG_ID;
  if (categoryCache?.blogId === blogId && Date.now() < categoryCache.expires) return categoryCache.categories;
  // The feed-level catalog covers the whole blog, not just the returned entry.
  // Confirmed on the production feed with max-results=1.
  const feed = await readFeed(feedUrl('summary', 1));
  if (feed['openSearch$totalResults']?.$t === '0') return [];
  const labels = new Set((feed.category || []).map(category => category.term));
  const categories = CATEGORY_LABELS.filter(label => labels.has(label));
  categoryCache = { categories, blogId, expires: Date.now() + 60_000 };
  return categories;
});

export async function getCategoryPosts(label: string, page: number) {
  const start = (page - 1) * CATEGORY_PAGE_SIZE + 1;
  if (!label || !Number.isSafeInteger(start) || start < 1 || start > ARTICLE_LOOKUP_LIMIT) {
    return { posts: [], totalPages: 0 };
  }
  const feed = await readFeed(feedUrl('default', CATEGORY_PAGE_SIZE, label, start));
  const total = Number(feed['openSearch$totalResults']?.$t || '0');
  if (!Number.isSafeInteger(total) || total < 0) throw new Error('Jumlah artikel kategori Blogger tidak valid.');
  const posts = (feed.entry || []).flatMap(entry => {
    const url = entry.link?.find(link => link.rel === 'alternate')?.href;
    if (!url || !entry.title?.$t || !entry.category?.some(category => category.term === label)) return [];
    try {
      const path = new URL(url).pathname;
      if (!/^\/\d{4}\/\d{2}\/[^/]+$/.test(path)) return [];
      const firstImage = entry.content?.$t?.match(/<img\b[^>]+src=["']([^"'<>]+)["']/i)?.[1];
      return [{
        id: entry.id?.$t || path,
        title: entry.title.$t,
        url,
        published: entry.published?.$t || '',
        images: firstImage ? [{ url: firstImage }] : entry['media$thumbnail']?.url ? [{ url: entry['media$thumbnail'].url }] : [],
      }];
    } catch {
      return [];
    }
  });
  return {
    posts,
    totalPages: Math.ceil(Math.min(total, ARTICLE_LOOKUP_LIMIT) / CATEGORY_PAGE_SIZE),
  };
}
