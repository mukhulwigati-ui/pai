import React, { Suspense } from 'react';
import Header from '../../components/Header';
import Footer from '../../components/Footer';
import { getArchive, searchArchive } from '../../lib/blogger-archive';
import { pageNumber } from '../../lib/seo';
import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Pencarian Artikel',
  robots: { index: false, follow: true, googleBot: { index: false, follow: true } },
};

const PAGE_SIZE = 10;

// Match titles first, then labels and published summaries across the archive.
async function SearchResults({ query, page }: { query: string; page: number }) {
  let archive;
  try { archive = await getArchive(); }
  catch { return <p role="status" className="text-sm py-10 text-gray-600">Arsip sementara tidak dapat dimuat. Silakan coba lagi nanti.</p>; }
  const matches = searchArchive(archive.posts, query);
  const totalPages = Math.ceil(matches.length / PAGE_SIZE);
  const results = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const href = (n: number) => `/search?q=${encodeURIComponent(query)}${n > 1 ? `&page=${n}` : ''}`;

  return (
    <div className="max-w-[652px] space-y-6 font-sans">
      <p className="text-sm text-[#70757a]">{matches.length} hasil ditemukan.</p>
      {results.length > 0 ? (
        results.map((post: any) => {
          const postPath = post.path;
          const formattedDate = new Date(post.published).toLocaleDateString('id-ID', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
          });

          // Ambil label pertama untuk simulasi breadcrumb Google
          const category = post.labels?.[0] || 'Berita';

          return (
            <div key={post.id} className="group flex flex-col">
              {/* 1. Baris Atas: Favicon Simulasi & Tautan Jalur Google Style */}
              <div className="flex items-center space-x-2.5 mb-1 text-xs text-[#4d5156] tracking-wide">
                <div className="w-6 h-6 rounded-full bg-orange-50 border border-orange-100 flex items-center justify-center flex-shrink-0 select-none">
                  <span className="text-[10px] font-black text-orange-600">G</span>
                </div>
                <div className="flex flex-col leading-none">
                  <span className="text-sm font-medium text-gray-900">Senyum</span>
                  <span className="text-xs text-[#4d5156] mt-0.5 truncate max-w-[250px] md:max-w-[400px]">
                    https://www.senyum.or.id › {category.toLowerCase()}
                  </span>
                </div>
              </div>

              {/* 2. Baris Tengah: Judul Biru Khas Google Search */}
              <Link href={postPath} className="mt-1 inline-block">
                <h2 className="text-xl font-normal text-[#1a0dab] group-hover:underline leading-tight tracking-normal font-sans">
                  {post.title}
                </h2>
              </Link>

              {/* 3. Baris Bawah: Snippet Deskripsi Berwarna Abu-Abu Liputan6 */}
              <p className="text-[14px] text-[#555555] leading-relaxed mt-1 font-normal">
                <span className="text-[#70757a] font-medium mr-1.5">{formattedDate} —</span>
                {post.snippet || 'Klik untuk membaca ulasan informasi, materi, dan perangkat ajar dari senyum.or.id selengkapnya...'}
              </p>
            </div>
          );
        })
      ) : (
        <p className="text-left py-10 text-[15px] text-[#555555]">
          {matches.length ? 'Tidak ada hasil di halaman ini.' : <>Tidak ada hasil ditemukan untuk kata kunci: <span className="font-bold">"{query}"</span></>}
        </p>
      )}
      {archive.truncated && <p className="text-xs text-gray-500">Pencarian mencakup 1.000 artikel terbaru.</p>}
      {totalPages > 1 && (
        <nav aria-label="Halaman hasil pencarian" className="flex flex-wrap items-center gap-4 text-sm">
          {page > 1 && <Link href={href(page - 1)} className="text-blue-800 underline">← Sebelumnya</Link>}
          <span>Halaman {page} dari {totalPages}</span>
          {page < totalPages && <Link href={href(page + 1)} className="text-blue-800 underline">Selanjutnya →</Link>}
        </nav>
      )}
    </div>
  );
}

export default async function SearchPage({ 
  searchParams 
}: { 
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const resolvedParams = await searchParams;
  const query = typeof resolvedParams.q === 'string' ? resolvedParams.q.trim().slice(0, 200) : '';
  const page = pageNumber(resolvedParams.page);

  return (
    <div className="min-h-screen bg-white font-sans text-[#373d45]">
      <Header />
      
      {/* Container diatur agar simetris dengan layout Google (padding kiri dominan) */}
      <main className="max-w-[1000px] mx-auto px-4 md:px-8 py-8">
        <div className="mb-8 border-b border-gray-100 pb-4">
          <h1 className="text-sm text-[#70757a] font-normal font-sans">
            Hasil pencarian untuk <span className="font-bold text-gray-800">{query ? `"${query}"` : 'Semua Berita'}</span>
          </h1>
        </div>

        {/* Suspense digunakan untuk menangani loading saat data diambil */}
        <Suspense fallback={<p className="text-left text-sm py-10 text-[#70757a]">Mencari berita...</p>}>
          <SearchResults query={query} page={page} />
        </Suspense>
      </main>

      <Footer />
    </div>
  );
}