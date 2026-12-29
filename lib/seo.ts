import type { Metadata } from 'next';

export const SITE_URL = 'https://www.senyum.or.id';
export const SITE_NAME = 'Senyum.or.id';
export const SITE_TITLE = 'Senyum.or.id - Senyum Guru, Pendidikan Maju';

export const CATEGORY_LABELS = [
  'Berita', 'Artikel', 'Opini', 'Video', 'Viral', 'Kurikulum', 'Teknologi',
  'Tips dan Trik', 'Kisah', 'Download', 'Lainnya',
] as const;

export function pageNumber(value: string | string[] | undefined): number {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return 1;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : 1;
}

// Cloudflare may deliver encoded dynamic segments; Next may already decode them.
export function decodeCategoryLabel(slug: string): string {
  try { return decodeURIComponent(slug); } catch { return slug; }
}

export function categoryPath(label: string, page = 1) {
  return `/category/${encodeURIComponent(label)}${page > 1 ? `?page=${page}` : ''}`;
}

export function staticPath(slug: string) {
  return `/p/${encodeURIComponent(slug.replace(/\.html$/i, ''))}`;
}

export function validDate(value?: string | null) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function summaryText(content?: string | null) {
  return (content || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|\s+/g, ' ')
    .trim().slice(0, 160);
}

export function safeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

export function publicMetadata(title: string, description: string, path: string, index = true): Metadata {
  const url = new URL(path, SITE_URL).href;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      locale: 'id_ID',
      siteName: SITE_NAME,
      title,
      description,
      url,
      images: [{ url: SITE_URL + '/opengraph-image', width: 1200, height: 630, alt: SITE_TITLE }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [SITE_URL + '/opengraph-image'],
    },
    robots: {
      index,
      follow: true,
      googleBot: { index, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 },
    },
  };
}
