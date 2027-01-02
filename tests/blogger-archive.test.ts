import { test } from 'node:test';
import assert from 'node:assert/strict';
import { articlePath, loadArchive, searchArchive, hydrateRanks } from '../lib/blogger-archive';

const titles = ['Umpan Balik yang Membantu Murid Belajar', 'Pendaftaran TKA 2027 SD dan SMP', 'Beban Kerja Guru dan TPG'];
const paths = ['/2026/12/blog-post_628.html', '/2026/12/blog-post_30.html', '/2026/05/kabar-gembira-jam-mengajar-guru.html'];
const older = '/2026/01/story-100.html';
const inventory = Array.from({ length: 101 }, (_, i) => ({
  id: { $t: String(i) },
  title: { $t: titles[i] || (i === 100 ? 'Panduan Kurikulum Pertama' : `Berita ${i}`) },
  link: [{ rel: 'alternate', href: 'https://www.guruonline.web.id' + (paths[i] || `/2026/01/story-${i}.html`) }],
  published: { $t: '2026-01-01T00:00:00Z' },
  summary: { $t: i === 100 ? 'Belajar menyiapkan perangkat ajar &amp; modul.' : 'Informasi pendidikan.' },
  category: [{ term: i === 100 ? 'Kurikulum' : 'Berita' }],
}));

test('public archive pages beyond the recent-post window; search title, labels and summaries', async () => {
  const starts: number[] = [];
  const fetcher = async (input: string | URL | Request) => {
    const url = new URL(String(input));
    assert.equal(url.hostname, 'www.blogger.com');
    assert.equal(url.pathname, '/feeds/fixture/posts/summary');
    assert.equal(url.searchParams.get('key'), null);
    assert.equal(url.searchParams.get('max-results'), '100');
    const start = Number(url.searchParams.get('start-index'));
    starts.push(start);
    return Response.json({ feed: { entry: inventory.slice(start - 1, start + 99), 'openSearch$totalResults': { $t: '101' } } });
  };
  const {posts,truncated} = await loadArchive('fixture', fetcher as typeof fetch);
  assert.deepEqual(starts, [1,101]);
  assert.equal(posts.length, 101);
  assert.equal(truncated, false);
  assert.equal(searchArchive(posts, ' pAnduan   KuRikulum ')[0].path, older);
  assert.equal(searchArchive(posts, 'PERANGKAT AJAR')[0].path, older);
  assert.equal(searchArchive(posts, 'Kurikulum')[0].path, older);
  assert.equal(searchArchive(posts, 'tidak ada').length, 0);
  assert.equal(posts[100].snippet, 'Belajar menyiapkan perangkat ajar & modul.');
  const ranks = hydrateRanks(posts, [
    { slug: paths[0], views: 50 }, { slug: paths[1], views: 40 },
    { slug: paths[2], views: 25 }, { slug: older, views: 22 },
    { slug: '/2026/01/missing.html', views: 19 }, { slug: paths[0], views: 15 },
    { slug: '//example.com/2026/01/story-1.html', views: 9 },
    { slug: '/dashboard', views: 8 }, { slug: '/search', views: 7 },
    { slug: '/2026/01/story-5.html', views: 0 },
  ]);
  assert.deepEqual(ranks.map(p => p.path), [...paths, older]);
  assert.deepEqual(ranks.slice(0,3).map(p => p.title), titles);
  assert.equal(ranks[3].url, 'https://www.senyum.or.id' + older);
  assert.deepEqual(hydrateRanks(posts, []), []);
});

test('invalid or incomplete feed is not shown as a valid empty archive', async () => {
  await assert.rejects(() => loadArchive('fixture', (async () => Response.json({feed: { 'openSearch$totalResults': { $t: '101' }, entry: [] }})) as typeof fetch), /belum lengkap/);
  await assert.rejects(() => loadArchive('fixture', (async () => new Response('', {status:503})) as typeof fetch), /503/);
  assert.equal(articlePath('/dashboard'),null);
  assert.equal(articlePath('/2026/01/story-1.html?bad=true'),null);
});

test('homepage cards fetch only the first summary page and never serialize article content', async () => {
  const { loadRecentEditorialCards } = await import('../lib/blogger-archive');
  const starts: number[] = [];
  const cards = await loadRecentEditorialCards('fixture', (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    starts.push(Number(url.searchParams.get('start-index')));
    assert.equal(url.pathname, '/feeds/fixture/posts/summary');
    assert.equal(url.searchParams.get('max-results'), '100');
    const entry = inventory.slice(0,100).map(item => ({
      ...item,
      content: { $t: 'COMPLETE ARTICLE SHOULD NOT BE A CARD' },
      'media$thumbnail': { url: 'https://blogger.googleusercontent.com/img/id/s72-c/photo.jpg' },
    }));
    return Response.json({ feed: { entry, 'openSearch$totalResults': { $t: '101' } } });
  }) as typeof fetch);
  assert.deepEqual(starts, [1]);
  assert.equal(cards.length,50);
  assert.equal(cards[0].title,titles[0]);
  assert.equal(cards[0].images[0].url,'https://blogger.googleusercontent.com/img/id/s600/photo.jpg');
  assert.doesNotMatch(JSON.stringify(cards),/COMPLETE ARTICLE/);
});
