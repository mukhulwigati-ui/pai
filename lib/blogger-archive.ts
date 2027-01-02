// Public summary feed, independent of the deploy-time Blogger adapter.
// Bound the archive to the same 1,000-entry horizon as article lookup.
import { cache } from 'react';
import { SITE_URL, validDate } from './seo';

const PUBLIC_BLOG_ID = '9179233071004791783';
const PAGE_SIZE = 100;
export const ARCHIVE_LIMIT = 1000;
const CACHE_MS = 120_000;

type AtomText = { $t?: string };
type FeedEntry = {
  id?: AtomText;
  title?: AtomText;
  published?: AtomText;
  summary?: AtomText;
  category?: { term?: string }[];
  link?: { rel?: string; href?: string }[];
  'media$thumbnail'?: { url?: string };
};
type Feed = { entry?: FeedEntry[]; 'openSearch$totalResults'?: AtomText };

export type ArchivePost = {
  id: string;
  path: string;
  url: string;
  title: string;
  published: string;
  labels: string[];
  snippet: string;
  images: { url: string }[];
};
export type Archive = { posts: ArchivePost[]; truncated: boolean };
export type ViewRow = { slug: string; views: number };
export type RankedPost = ArchivePost & { totalViews: number };

export function articlePath(value: string): string | null {
  if (typeof value !== 'string' || value.startsWith('//')) return null;
  try {
    const url = new URL(value, SITE_URL);
    if (!/^\/\d{4}\/\d{2}\/[A-Za-z0-9_-]+\.html$/.test(url.pathname) || url.search || url.hash) return null;
    return url.pathname;
  } catch { return null; }
}

function plainText(value = '') {
  return value.replace(/<[^>]*>/g, ' ')
    .replace(/&(?:nbsp|amp|quot|apos|lt|gt|#39|#160);/gi, entity => ({
      '&nbsp;': ' ', '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<',
      '&gt;': '>', '&#39;': "'", '&#160;': ' ',
    } as Record<string, string>)[entity.toLowerCase()] || ' ')
    .replace(/\s+/g, ' ').trim();
}

function normalize(entry: FeedEntry): ArchivePost | null {
  const path = articlePath(entry.link?.find(link => link.rel === 'alternate')?.href || '');
  const title = plainText(entry.title?.$t);
  const published = validDate(entry.published?.$t);
  if (!path || !title || !published) return null;
  const thumbnail = entry['media$thumbnail']?.url;
  // Blogger's summary provides a 72px crop; use its verified larger variant.
  const image = thumbnail?.startsWith('https://blogger.googleusercontent.com/')
    ? thumbnail.replace('/s72-c/', '/s600/')
    : thumbnail;
  const images = image && /^https:\/\//.test(image) ? [{ url: image }] : [];
  return {
    id: entry.id?.$t || path, path, url: new URL(path, SITE_URL).href, title, published,
    labels: (entry.category || []).flatMap(c => typeof c.term === 'string' ? [c.term] : []),
    snippet: plainText(entry.summary?.$t).slice(0, 400), images,
  };
}

type ArchivePage = { posts: ArchivePost[]; total: number };

function publicBlogId() {
  return process.env.BLOGGER_BLOG_ID || process.env.BLOG_ID || PUBLIC_BLOG_ID;
}

async function loadArchivePage(blogId: string, start: number, fetcher: typeof fetch): Promise<ArchivePage> {
  const url = new URL(`https://www.blogger.com/feeds/${encodeURIComponent(blogId)}/posts/summary`);
  url.searchParams.set('alt', 'json');
  url.searchParams.set('max-results', String(PAGE_SIZE));
  url.searchParams.set('start-index', String(start));
  const response = await fetcher(url, { cache: 'no-store', signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error(`Arsip Blogger tidak tersedia (HTTP ${response.status}).`);
  const { feed } = await response.json() as { feed?: Feed };
  if (!feed) throw new Error('Respons arsip Blogger tidak valid.');
  const total = Number(feed['openSearch$totalResults']?.$t);
  if (!Number.isSafeInteger(total) || total < 0) throw new Error('Jumlah artikel Blogger tidak valid.');
  const entries = feed.entry || [];
  if (entries.length < Math.min(PAGE_SIZE, Math.max(total - start + 1, 0))) {
    throw new Error('Arsip Blogger belum lengkap.');
  }
  return { posts: entries.flatMap(entry => {
    const post = normalize(entry);
    return post ? [post] : [];
  }), total };
}

// The homepage needs at most 50 cards, never the entire archive or article HTML.
// Share the first public summary page with search/rankings when both are needed.
// Resolve in-flight requests only within a render (React cache), while completed
// success results may be read by a later Worker request for at most two minutes.
let firstPageCache: { expires: number; blogId: string; page: ArchivePage } | undefined;
const getFirstPage = cache(async (): Promise<ArchivePage> => {
  const blogId = publicBlogId();
  if (firstPageCache?.blogId === blogId && Date.now() < firstPageCache.expires) return firstPageCache.page;
  const page = await loadArchivePage(blogId, 1, fetch);
  firstPageCache = { page, blogId, expires: Date.now() + CACHE_MS };
  return page;
});

export async function loadRecentEditorialCards(blogId: string, fetcher: typeof fetch = fetch): Promise<ArchivePost[]> {
  const result = await loadArchivePage(blogId, 1, fetcher);
  return recentCards(result);
}

function recentCards(page: ArchivePage): ArchivePost[] {
  if (page.posts.length < Math.min(page.total, PAGE_SIZE)) {
    throw new Error('Ringkasan artikel Blogger belum lengkap.');
  }
  return page.posts.slice(0, 50);
}

export async function getRecentEditorialCards(): Promise<ArchivePost[]> {
  return recentCards(await getFirstPage());
}

export async function loadArchive(blogId = publicBlogId(), fetcher: typeof fetch = fetch, firstPage?: ArchivePage): Promise<Archive> {
  const byPath = new Map<string, ArchivePost>();
  let total = 0;
  for (let start = 1; start <= ARCHIVE_LIMIT; start += PAGE_SIZE) {
    const result = start === 1 && firstPage ? firstPage : await loadArchivePage(blogId, start, fetcher);
    total = result.total;
    for (const post of result.posts) {
      if (!byPath.has(post.path)) byPath.set(post.path, post);
    }
    if (start + PAGE_SIZE - 1 >= total) break;
  }
  return { posts: [...byPath.values()], truncated: total > ARCHIVE_LIMIT };
}

// Cache only completed public data across requests. React memoizes in-flight
// work within the current render, never across Workers request contexts.
let cached: { expires: number; result: Archive } | undefined;
export const getArchive = cache(async (): Promise<Archive> => {
  if (cached && Date.now() < cached.expires) return cached.result;
  const first = await getFirstPage();
  // If later pages are needed, start a fresh, consistent archive scan rather
  // than combining a previously cached first page with shifted live offsets.
  const result = await loadArchive(publicBlogId(), fetch, first.total <= PAGE_SIZE ? first : undefined);
  cached = { result, expires: Date.now() + CACHE_MS };
  return result;
});

const searchable = (value: string) => value.normalize('NFKC').toLocaleLowerCase('id-ID').replace(/\s+/g, ' ').trim();
export function searchArchive(posts: ArchivePost[], query: string): ArchivePost[] {
  const term = searchable(query);
  if (!term) return posts;
  const words = term.split(' ');
  return posts.map(post => {
    const title = searchable(post.title);
    const corpus = searchable([post.title, ...post.labels, post.snippet].join(' '));
    const score = title.includes(term) ? 3 : words.every(word => title.includes(word)) ? 2 : words.every(word => corpus.includes(word)) ? 1 : 0;
    return { post, score };
  }).filter(match => match.score > 0).sort((a, b) => b.score - a.score).map(match => match.post);
}

export function hydrateRanks(posts: ArchivePost[], rows: ViewRow[]): RankedPost[] {
  const byPath = new Map(posts.map(post => [post.path, post]));
  const seen = new Set<string>();
  const ranked: RankedPost[] = [];
  for (const row of rows) {
    // Only exact paths from the published index; reject arbitrary absolute/relative links.
    if (!row.slug.startsWith('/') || articlePath(row.slug) !== row.slug ||
        !Number.isFinite(row.views) || row.views <= 0 || seen.has(row.slug)) continue;
    const post = byPath.get(row.slug);
    if (!post) continue;
    seen.add(row.slug);
    ranked.push({ ...post, totalViews: row.views });
  }
  return ranked;
}
