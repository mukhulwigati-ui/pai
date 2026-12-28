// Kept separate from lib/blogger.ts: the established Cloudflare build replaces
// the latter with a keyless public Blogger feed adapter after the Vercel migration.
type SitemapPost = { url: string; published?: string; updated?: string };
type AtomEntry = { published?: { $t?: string }; updated?: { $t?: string }; link?: { rel?: string; href?: string }[] };
const PUBLIC_BLOG_ID = '9179233071004791783';

async function getFeedPosts(blogId: string): Promise<SitemapPost[]> {
  const posts: SitemapPost[] = [];
  // Matches the production article lookup's 1,000-entry search horizon.
  for (let start = 1; start <= 1000; start += 100) {
    const url = new URL(`https://www.blogger.com/feeds/${blogId}/posts/default`);
    url.searchParams.set('alt', 'json');
    url.searchParams.set('max-results', '100');
    url.searchParams.set('start-index', String(start));
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error(`Sitemap Blogger feed gagal (HTTP ${response.status}).`);
    const result = await response.json() as { feed?: { entry?: AtomEntry[]; 'openSearch$totalResults'?: { $t?: string } } };
    if (!result.feed) throw new Error('Sitemap: respons feed Blogger tidak valid.');
    const entries = result.feed.entry || [];
    const total = Number(result.feed['openSearch$totalResults']?.$t || '0');
    for (const entry of entries) {
      const url = entry.link?.find(link => link.rel === 'alternate')?.href;
      if (url) posts.push({ url, published: entry.published?.$t, updated: entry.updated?.$t });
    }
    if (entries.length < 100 || (total > 0 && start + 99 >= total)) break;
  }
  return posts;
}

export async function getSitemapPosts(): Promise<SitemapPost[]> {
  const blogId = process.env.BLOGGER_BLOG_ID || process.env.BLOG_ID;
  const apiKey = process.env.BLOGGER_API_KEY || process.env.NEXT_PUBLIC_BLOGGER_API_KEY;
  // Cloudflare production deliberately runs without an API key; use its same
  // verified public feed. Keep the API v3 adapter for the original deployment.
  if (!blogId || !apiKey) return getFeedPosts(blogId || PUBLIC_BLOG_ID);

  const posts: SitemapPost[] = [];
  const seenTokens = new Set<string>();
  let pageToken: string | undefined;
  do {
    const url = new URL(`https://www.googleapis.com/blogger/v3/blogs/${blogId}/posts`);
    url.searchParams.set('key', apiKey);
    url.searchParams.set('maxResults', '100');
    url.searchParams.set('fetchBodies', 'false');
    url.searchParams.set('fetchImages', 'false');
    url.searchParams.set('fields', 'nextPageToken,items(url,published,updated)');
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const response = await fetch(url, { next: { revalidate: 900 } });
    if (!response.ok) throw new Error(`Sitemap Blogger gagal (HTTP ${response.status}).`);
    const data = await response.json() as { items?: SitemapPost[]; nextPageToken?: string };
    if (Array.isArray(data.items)) posts.push(...data.items);
    pageToken = data.nextPageToken;
    if (pageToken && (seenTokens.has(pageToken) || seenTokens.size >= 499)) {
      throw new Error('Sitemap Blogger membutuhkan pemisahan sitemap atau token tidak valid.');
    }
    if (pageToken) seenTokens.add(pageToken);
  } while (pageToken);
  return posts;
}
