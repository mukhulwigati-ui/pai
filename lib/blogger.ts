// Menyesuaikan langsung dengan nama variabel di screenshot Vercel Anda
const BLOG_ID = process.env.BLOGGER_BLOG_ID || process.env.BLOG_ID || "";
const API_KEY = process.env.BLOGGER_API_KEY || process.env.NEXT_PUBLIC_BLOGGER_API_KEY || ""; 

type BloggerPost = {
  id: string;
  title: string;
  url: string;
  published: string;
  updated?: string;
  author?: { displayName?: string };
  labels?: string[];
  images?: { url: string }[];
  content?: string;
};

type BloggerPage = Pick<BloggerPost, 'id' | 'title' | 'url' | 'published' | 'content'>;

function normalizePost(post: BloggerPost) {
  const content = post.content || '';
  const firstImage = content.match(/<img[^>]+src="([^">]+)"/)?.[1];

  return {
    id: post.id,
    title: post.title,
    url: post.url,
    published: post.published,
    updated: post.updated,
    author: post.author,
    labels: post.labels || [],
    images: post.images?.length ? post.images : firstImage ? [{ url: firstImage }] : [],
    content,
    snippet: content
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|\s+/g, ' ')
      .trim()
      .slice(0, 160),
  };
}

export async function getPosts() {
  // Jika key murni kosong, berikan log di runtime server Vercel
  if (!BLOG_ID || !API_KEY) {
    console.error("CRITICAL ERROR: BLOGGER_BLOG_ID atau BLOGGER_API_KEY tidak terbaca oleh Vercel!");
    return [];
  }

  const url = `https://www.googleapis.com/blogger/v3/blogs/${BLOG_ID}/posts?key=${API_KEY}&maxResults=50&fetchImages=true`;

  try {
    const res = await fetch(url, {
      cache: 'no-store', // Pastikan tidak mengunci cache kosong saat runtime
      headers: {
        'Content-Type': 'application/json',
      }
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error(`Google API Error Status: ${res.status}. Response: ${errText}`);
      return [];
    }

    const data = await res.json();

    if (!data.items || !Array.isArray(data.items)) {
      return [];
    }

    return (data.items as BloggerPost[]).map(normalizePost);

  } catch (error) {
    console.error("Exception caught pada server-side fetching:", error);
    return [];
  }
}

export async function getPostByPath(path: string) {
  if (!BLOG_ID || !API_KEY) {
    throw new Error('Konfigurasi Blogger belum lengkap.');
  }

  const url = new URL(`https://www.googleapis.com/blogger/v3/blogs/${BLOG_ID}/posts/bypath`);
  url.searchParams.set('path', path);
  url.searchParams.set('key', API_KEY);

  const response = await fetch(url, { cache: 'no-store' }).catch(() => {
    throw new Error('Blogger tidak dapat dihubungi.');
  });

  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`Blogger gagal memuat artikel (HTTP ${response.status}).`);
  }

  return normalizePost(await response.json());
}

// 3. FUNGSI BARU: Mengambil semua Halaman Statis (Pages) dari Blogger
export async function getPages() {
  if (!BLOG_ID || !API_KEY) return [];

  // Perhatikan endpoint menggunakan /pages, bukan /posts
  const url = `https://www.googleapis.com/blogger/v3/blogs/${BLOG_ID}/pages?key=${API_KEY}`;

  try {
    const res = await fetch(url, {
      next: { revalidate: 3600 }, // Cache selama 1 jam
      headers: { 'Content-Type': 'application/json' }
    });

    if (!res.ok) return [];

    const data = await res.json();
    if (!data.items || !Array.isArray(data.items)) return [];

    return (data.items as BloggerPage[]).map((page) => ({
      id: page.id,
      title: page.title,
      url: page.url, // Contoh: https://www.guruonline.web.id/p/disclaimer.html
      published: page.published,
      content: page.content || ''
    }));
  } catch (error) {
    console.error("Gagal mengambil data Halaman Blogger:", error);
    return [];
  }
}

// 4. FUNGSI BARU: Mencari satu halaman spesifik berdasarkan Path (Misal: /p/disclaimer.html)
export async function getPageByPath(path: string) {
  const pages = await getPages();
  
  const foundPage = pages.find((page) => {
    try {
      const pagePath = new URL(page.url).pathname; // Mengambil /p/disclaimer.html
      return pagePath.replace(/^\/|\/$/g, '') === path.replace(/^\/|\/$/g, '');
    } catch {
      return false;
    }
  });

  return foundPage || null;
}

// Sitemap needs the complete public article inventory, not just the homepage's
// 50 latest posts. Lightweight fields avoid downloading full article bodies.
export type SitemapPost = Pick<BloggerPost, 'url' | 'published' | 'updated' | 'labels'>;

export async function getSitemapPosts(): Promise<SitemapPost[]> {
  if (!BLOG_ID || !API_KEY) throw new Error('Konfigurasi Blogger belum lengkap.');
  const posts: SitemapPost[] = [];
  const seenTokens = new Set<string>();
  let pageToken: string | undefined;
  do {
    const url = new URL(`https://www.googleapis.com/blogger/v3/blogs/${BLOG_ID}/posts`);
    url.searchParams.set('key', API_KEY);
    url.searchParams.set('maxResults', '100');
    url.searchParams.set('fetchBodies', 'false');
    url.searchParams.set('fetchImages', 'false');
    url.searchParams.set('fields', 'nextPageToken,items(url,published,updated,labels)');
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
