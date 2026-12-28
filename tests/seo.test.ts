import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryPath, pageNumber, publicMetadata, safeJsonLd, staticPath, validDate } from '../lib/seo';
import robots from '../app/robots';

test('public routes use unique, correctly encoded Senyum canonicals', () => {
  assert.equal(categoryPath('Tips dan Trik'), '/category/Tips%20dan%20Trik');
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
    assert.ok(!entries.some(e => e.url.includes('/category/Opini') || e.url.includes('/dashboard')));
    assert.equal(entries.find(e => e.url.endsWith('first.html'))?.lastModified, '2026-01-02T00:00:00.000Z');
    assert.equal(entries.find(e => e.url === 'https://www.senyum.or.id/')?.lastModified, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
