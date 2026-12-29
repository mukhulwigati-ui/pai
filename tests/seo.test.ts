import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryPath, decodeCategoryLabel, pageNumber, publicMetadata, safeJsonLd, staticPath, validDate } from '../lib/seo';
import robots from '../app/robots';

test('public routes use unique, correctly encoded Senyum canonicals', () => {
  assert.equal(categoryPath('Tips dan Trik'), '/category/Tips%20dan%20Trik');
  assert.equal(decodeCategoryLabel('Tips%20dan%20Trik'), 'Tips dan Trik');
  assert.equal(decodeCategoryLabel('Tips dan Trik'), 'Tips dan Trik');
  assert.equal(decodeCategoryLabel('%broken'), '%broken');
  assert.equal(categoryPath(decodeCategoryLabel('Tips%20dan%20Trik')), '/category/Tips%20dan%20Trik');
  assert.equal(categoryPath('Berita', 2), '/category/Berita?page=2');
  assert.equal(staticPath('about-us.html'), '/p/about-us');
  assert.equal(pageNumber('-1'), 1);
  assert.equal(pageNumber('9007199254740993'), 1);
  assert.equal(pageNumber('2'), 2);
  const metadata = publicMetadata('Berita', 'Berita pendidikan', categoryPath('Berita', 2));
  assert.equal(metadata.alternates?.canonical, 'https://www.senyum.or.id/category/Berita?page=2');
  assert.equal(metadata.openGraph?.url, metadata.alternates?.canonical);
  assert.equal(publicMetadata('Kosong', 'Kosong', '/category/Kosong', false).robots && (publicMetadata('Kosong', 'Kosong', '/category/Kosong', false).robots as { index: boolean }).index, false);
});

test('crawlable Next assets; internal area still excluded', () => {
  const rules = robots().rules;
  const rule = Array.isArray(rules) ? rules[0] : rules;
  assert.ok(Array.isArray(rule.disallow));
  assert.ok(rule.disallow.includes('/dashboard'));
  assert.ok(rule.disallow.includes('/api/'));
  assert.ok(!rule.disallow.some(path => '/_next/static/example.js'.startsWith(path)));
});

test('dates are honest and JSON-LD cannot close its script', () => {
  assert.equal(validDate(undefined), undefined);
  assert.equal(validDate('invalid-date'), undefined);
  assert.equal(validDate('2026-01-02T00:00:00+07:00'), '2026-01-01T17:00:00.000Z');
  const payload = { headline: '</script><script>alert(1)</script>' };
  assert.ok(!safeJsonLd(payload).includes('<'));
  assert.deepEqual(JSON.parse(safeJsonLd(payload)), payload);
});

test('sitemap follows Blogger pagination, omits empty categories and private routes, keeps source dates', async () => {
  process.env.BLOGGER_BLOG_ID = 'fixture';
  process.env.BLOGGER_API_KEY = 'fixture';
  const originalFetch = globalThis.fetch;
  let pageRequests = 0;
  try {
    globalThis.fetch = async input => {
      const url = new URL(String(input));
      if (url.hostname === 'www.blogger.com') {
        assert.equal(url.pathname, '/feeds/fixture/posts/summary');
        assert.equal(url.searchParams.get('max-results'), '1');
        return Response.json({ feed: { category: [{ term: 'Berita' }, { term: 'Kurikulum' }] } });
      }
      assert.equal(url.hostname, 'www.googleapis.com');
      const post = { url: 'https://old.example/2026/01/first.html', published: '2026-01-02T00:00:00Z', labels: ['Berita'] };
      if (url.pathname.endsWith('/pages')) {
        return Response.json({ items: [{ url: 'https://old.example/p/contact.html', published: '2025-01-01T00:00:00Z' }] });
      }
      if (url.searchParams.get('fetchBodies') === 'false') {
        pageRequests++;
        return url.searchParams.has('pageToken')
          ? Response.json({ items: [{ url: 'https://old.example/2025/12/older.html', published: '2025-12-01T00:00:00Z' }, { url: 'https://old.example/dashboard/student' }] })
          : Response.json({ nextPageToken: 'next', items: [post] });
      }
      return Response.json({ items: [post] });
    };
    const { default: sitemap } = await import('../app/sitemap');
    const entries = await sitemap();
    assert.equal(pageRequests, 2);
    assert.ok(entries.some(e => e.url === 'https://www.senyum.or.id/2025/12/older.html'));
    assert.ok(entries.some(e => e.url === 'https://www.senyum.or.id/p/contact'));
    assert.ok(entries.some(e => e.url === 'https://www.senyum.or.id/category/Berita'));
    assert.ok(entries.some(e => e.url === 'https://www.senyum.or.id/category/Kurikulum'));
    assert.ok(!entries.some(e => e.url.includes('/category/Opini') || e.url.includes('/dashboard')));
    assert.equal(entries.find(e => e.url.endsWith('first.html'))?.lastModified, '2026-01-02T00:00:00.000Z');
    assert.equal(entries.find(e => e.url === 'https://www.senyum.or.id/')?.lastModified, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Cloudflare migrated Blogger feed adapter works without an API key', async () => {
  const keys = ['BLOGGER_BLOG_ID', 'BLOG_ID', 'BLOGGER_API_KEY', 'NEXT_PUBLIC_BLOGGER_API_KEY'];
  const saved = keys.map(key => process.env[key]);
  const originalFetch = globalThis.fetch;
  try {
    keys.forEach(key => delete process.env[key]);
    const starts: string[] = [];
    globalThis.fetch = async input => {
      const url = new URL(String(input));
      assert.equal(url.hostname, 'www.blogger.com');
      assert.equal(url.pathname, '/feeds/9179233071004791783/posts/default');
      assert.equal(url.searchParams.get('key'), null);
      const start = url.searchParams.get('start-index') || '';
      starts.push(start);
      const count = start === '1' ? 100 : 1;
      const entries = Array.from({ length: count }, (_, i) => ({
        link: [{ rel: 'alternate', href: `https://old.example/2026/01/post-${start}-${i}.html` }],
        updated: { $t: '2026-01-02T00:00:00Z' },
      }));
      return Response.json({ feed: { entry: entries, 'openSearch$totalResults': { $t: '101' } } });
    };
    const { getSitemapPosts } = await import('../lib/blogger-sitemap');
    const posts = await getSitemapPosts();
    assert.equal(posts.length, 101);
    assert.deepEqual(starts, ['1', '101']);
    assert.equal(posts[100].updated, '2026-01-02T00:00:00Z');
  } finally {
    globalThis.fetch = originalFetch;
    keys.forEach((key, i) => saved[i] === undefined ? delete process.env[key] : process.env[key] = saved[i]);
  }
});

test('the oldest article of 51 remains reachable via label feed; menu stays bounded', async () => {
  const keys = ['BLOGGER_BLOG_ID', 'BLOG_ID', 'BLOGGER_API_KEY', 'NEXT_PUBLIC_BLOGGER_API_KEY'];
  const saved = keys.map(key => process.env[key]);
  const originalFetch = globalThis.fetch;
  try {
    keys.forEach(key => delete process.env[key]);
    const inventory = Array.from({ length: 51 }, (_, index) => ({
      id: { $t: String(index) },
      title: { $t: index === 50 ? 'Panduan Kurikulum pertama' : `Berita ${index}` },
      published: { $t: '2026-01-01T00:00:00Z' },
      link: [{ rel: 'alternate', href: `https://old.example/2026/01/story-${index}.html` }],
      category: [{ term: index === 50 ? 'Kurikulum' : 'Berita' }],
    }));
    const requests: string[] = [];
    globalThis.fetch = async input => {
      const url = new URL(String(input));
      requests.push(url.pathname + url.search);
      assert.equal(url.hostname, 'www.blogger.com');
      assert.equal(url.searchParams.get('key'), null);
      if (url.pathname.endsWith('/summary')) {
        assert.equal(url.searchParams.get('max-results'), '1');
        // Blogger includes the complete label catalog alongside a single recent entry.
        return Response.json({ feed: { category: [{ term: 'Berita' }, { term: 'Kurikulum' }],
          entry: inventory.slice(0, 1), 'openSearch$totalResults': { $t: '51' } } });
      }
      assert.ok(url.pathname.includes('/posts/default/-/'));
      assert.equal(url.searchParams.get('max-results'), '10');
      const label = decodeURIComponent(url.pathname.split('/-/')[1]);
      const matching = inventory.filter(post => post.category.some(x => x.term === label));
      const start = Number(url.searchParams.get('start-index')) - 1;
      return Response.json({ feed: { entry: matching.slice(start, start + 10),
        'openSearch$totalResults': { $t: String(matching.length) } } });
    };
    const { getPopulatedCategories, getCategoryPosts } = await import('../lib/blogger-categories');
    assert.deepEqual(await getPopulatedCategories(), ['Berita', 'Kurikulum']);
    assert.equal(requests.length, 1, 'homepage/header only reads one small summary');
    const oldest = await getCategoryPosts('Kurikulum', 1);
    assert.equal(oldest.posts[0].title, 'Panduan Kurikulum pertama');
    assert.equal(new URL(oldest.posts[0].url).pathname, '/2026/01/story-50.html');
    assert.equal(oldest.totalPages, 1);
    const news = await getCategoryPosts('Berita', 5);
    assert.equal(news.posts.length, 10);
    assert.equal(news.totalPages, 5);
    assert.equal(news.posts[0].id, '40');
    assert.equal((await getCategoryPosts('Berita', 6)).posts.length, 0);
    const tips = await getCategoryPosts(decodeCategoryLabel('Tips%20dan%20Trik'), 1);
    assert.equal(tips.posts.length, 0);
    assert.equal(tips.totalPages, 0);
    assert.ok(requests.some(url => url.includes('/-/Tips%20dan%20Trik?')));
    const before = requests.length;
    assert.equal((await getCategoryPosts('Berita', Number.MAX_SAFE_INTEGER)).posts.length, 0);
    assert.equal(requests.length, before);
  } finally {
    globalThis.fetch = originalFetch;
    keys.forEach((key, i) => saved[i] === undefined ? delete process.env[key] : process.env[key] = saved[i]);
  }
});
