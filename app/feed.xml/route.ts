import { NextResponse } from 'next/server';
import { getPosts } from '@/lib/blogger';

const SITE_URL = 'https://www.senyum.or.id';

function escapeXml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export async function GET() {
  const posts = await getPosts();
  const items: string[] = [];

  for (const post of posts) {
    if (!post.url || !post.title) continue;

    let path: string;
    try {
      path = new URL(post.url).pathname;
    } catch {
      continue;
    }

    const link = escapeXml(`${SITE_URL}${path}`);
    const published = new Date(post.published);
    const pubDate = Number.isNaN(published.getTime())
      ? ''
      : `\n      <pubDate>${published.toUTCString()}</pubDate>`;

    items.push(`    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>${pubDate}
      <description>${escapeXml(post.snippet)}</description>
    </item>`);
  }

  const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Senyum.or.id</title>
    <link>${SITE_URL}</link>
    <description>Berita pendidikan, perangkat ajar, dan informasi guru Indonesia.</description>
    <language>id-id</language>
    <atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml" />
${items.join('\n')}
  </channel>
</rss>`;

  return new NextResponse(feed, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=600',
    },
  });
}
