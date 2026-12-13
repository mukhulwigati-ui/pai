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
  if (!BLOG_ID || !API_KEY) return null;

  const url = new URL(`https://www.googleapis.com/blogger/v3/blogs/${BLOG_ID}/posts/bypath`);
  url.searchParams.set('path', path);
  url.searchParams.set('key', API_KEY);

  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) {
      if (response.status !== 404) {
        console.error('Gagal mengambil artikel Blogger:', response.status);
      }
      return null;
    }

    return normalizePost(await response.json());
  } catch (error) {
    console.error('Gagal mengambil artikel Blogger:', error);
    return null;
  }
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
