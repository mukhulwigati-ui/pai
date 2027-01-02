import React from 'react';
import type { Metadata } from 'next';
import { safeJsonLd } from '../lib/seo';
import Header from '../components/Header';
import Footer from '../components/Footer';
import HeroSection from '../components/HeroSection';
import NewsGrid from '../components/NewsGrid';
import VideoSection from '../components/VideoSection';
import BeritaPilihan from '../components/BeritaPilihan';
import CategoryBlocks from '../components/CategoryBlocks';
import { getPosts } from '../lib/blogger';
import { getRankedArticles } from '../lib/article-rankings';
import { getRecentEditorialCards, type ArchivePost } from '../lib/blogger-archive';

// ============================================================================
// SITE CONFIG
// ============================================================================

const SITE_NAME = 'Senyum.or.id';
const SITE_SHORT_NAME = 'Senyum';
const SITE_URL = 'https://www.senyum.or.id';
const SITE_TAGLINE = 'Senyum Guru, Pendidikan Maju';

const SITE_DESCRIPTION =
  'Senyum.or.id adalah media guru dan pendidikan Indonesia yang menyajikan berita pendidikan, informasi guru, perangkat ajar, materi pembelajaran, kurikulum, inspirasi mengajar, serta berbagai referensi pendidikan Indonesia.';

// ============================================================================
// DYNAMIC RENDERING
// ============================================================================

// Memastikan Vercel selalu mengambil data terbaru dari Blogger API
// ketika halaman diakses.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { absolute: `${SITE_NAME} - Media Guru dan Pendidikan Indonesia` },
  description: SITE_DESCRIPTION,
  alternates: { canonical: SITE_URL + '/' },
  openGraph: {
    type: 'website', locale: 'id_ID', siteName: SITE_NAME,
    url: SITE_URL + '/', title: `${SITE_NAME} - Media Guru dan Pendidikan Indonesia`,
    description: SITE_DESCRIPTION,
    images: [{ url: SITE_URL + '/opengraph-image', width: 1200, height: 630, alt: SITE_TAGLINE }],
  },
};

// ============================================================================
// HOME PAGE
// ============================================================================

type EditorialCard = Pick<ArchivePost, 'id' | 'title' | 'url' | 'published' | 'labels' | 'images'>;

async function getHomepageCards(): Promise<EditorialCard[]> {
  const cards = await getRecentEditorialCards().catch(() => []);
  if (cards.length && cards.every(card => card.images.length)) return cards;
  return getPosts();
}

export default async function Home() {
  // Public summary cards avoid downloading or sending entire article HTML.
  // Blogger may omit a thumbnail in its summary; fall back to the current
  // complete feed if any card has no image or the summary request fails.
  const [allPosts, ranked] = await Promise.all([
    getHomepageCards(),
    getRankedArticles(),
  ]);

  // Proteksi jika Blogger API gagal / mengembalikan data bukan array
  const safePosts = Array.isArray(allPosts) ? allPosts : [];

  // ==========================================================================
  // JSON-LD / STRUCTURED DATA
  // ==========================================================================

  const jsonLdData = {
    '@context': 'https://schema.org',

    '@graph': [
      // ======================================================================
      // WEBSITE
      // ======================================================================
      {
        '@type': 'WebSite',

        '@id': `${SITE_URL}/#website`,

        url: SITE_URL,

        name: SITE_NAME,

        alternateName: [
          SITE_SHORT_NAME,
          'Senyum Guru',
        ],

        description: SITE_DESCRIPTION,

        publisher: {
          '@id': `${SITE_URL}/#organization`,
        },

        inLanguage: 'id-ID',
      },

      // ======================================================================
      // ORGANIZATION
      // ======================================================================
      {
        '@type': 'Organization',

        '@id': `${SITE_URL}/#organization`,

        name: SITE_NAME,

        alternateName: SITE_SHORT_NAME,

        url: SITE_URL,

        slogan: SITE_TAGLINE,

        description: SITE_DESCRIPTION,

        logo: {
          '@type': 'ImageObject',

          '@id': `${SITE_URL}/#logo`,

          url: `${SITE_URL}/logo-senyum.png`,

          contentUrl: `${SITE_URL}/logo-senyum.png`,

          caption: `${SITE_NAME} - ${SITE_TAGLINE}`,
        },

        image: {
          '@id': `${SITE_URL}/#logo`,
        },
      },

      // ======================================================================
      // WEB PAGE
      // ======================================================================
      {
        '@type': 'WebPage',

        '@id': `${SITE_URL}/#webpage`,

        url: SITE_URL,

        name: `${SITE_NAME} - ${SITE_TAGLINE}`,

        description: SITE_DESCRIPTION,

        isPartOf: {
          '@id': `${SITE_URL}/#website`,
        },

        about: {
          '@id': `${SITE_URL}/#organization`,
        },

        primaryImageOfPage: {
          '@type': 'ImageObject',

          url: `${SITE_URL}/opengraph-image`,

          width: 1200,

          height: 630,

          caption: `${SITE_NAME} - ${SITE_TAGLINE}`,
        },

        inLanguage: 'id-ID',
      },
    ],
  };

  // ==========================================================================
  // RENDER
  // ==========================================================================

  return (
    <div className="min-h-screen bg-gray-50 font-sans antialiased text-[#373d45]">

      {/* ================================================================ */}
      {/* JSON-LD SEO */}
      {/* ================================================================ */}

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd(jsonLdData),
        }}
      />

      {/* ================================================================ */}
      {/* HEADER */}
      {/* ================================================================ */}

      <Header />

      {/* ================================================================ */}
      {/* MAIN CONTENT */}
      {/* ================================================================ */}

      <main
        className="
          max-w-[1000px]
          mx-auto
          px-4
          py-8
          space-y-12

          [&_h1]:text-[#373d45]
          [&_h1]:font-bold

          [&_h2]:text-[#373d45]
          [&_h2]:font-bold

          [&_h3]:text-[#373d45]
          [&_h3]:font-bold

          [&_h4]:text-[#373d45]
          [&_h4]:font-bold

          [&_h5]:text-[#373d45]
          [&_h5]:font-bold

          [&_h6]:text-[#373d45]
          [&_h6]:font-bold

          [&_nav_a]:text-[#4b5461]
          [&_nav_a]:font-bold

          [&_nav_a:hover]:text-[#087F8C]

          [&_.group:hover_h1]:text-[#087F8C]
          [&_.group:hover_h2]:text-[#087F8C]
          [&_.group:hover_h3]:text-[#087F8C]
          [&_.group:hover_h4]:text-[#087F8C]
          [&_.group:hover_h5]:text-[#087F8C]

          [&_.group\/card:hover_h4]:text-[#087F8C]

          [&_nav_a.text-orange-600]:text-[#F15A24]

          [&_.text-orange-600]:text-[#F15A24]

          [&_.text-teal-600]:text-[#087F8C]
        "
      >
        <header className="space-y-2">
          <h1 className="text-2xl font-bold md:text-3xl">Senyum Guru, Pendidikan Maju</h1>
          <p className="text-sm text-gray-600">Berita pendidikan, informasi guru, perangkat ajar, materi pembelajaran, dan inspirasi mengajar untuk pendidik Indonesia.</p>
        </header>

        {/* ============================================================ */}
        {/* EMPTY / ERROR STATE */}
        {/* ============================================================ */}

        {safePosts.length === 0 ? (
          <div
            className="
              w-full
              text-center
              py-20
              px-6
              border
              border-gray-200
              bg-white
              rounded-2xl
              shadow-sm
            "
          >
            <div
              className="
                w-12
                h-12
                mx-auto
                mb-5
                rounded-full
                border-4
                border-gray-200
                border-t-[#087F8C]
                animate-spin
              "
            />

            <p className="text-[#373d45] font-bold text-lg">
              Sedang memuat informasi pendidikan...
            </p>

            <p className="text-gray-500 text-sm mt-2">
              Mohon tunggu sebentar. Kami sedang mengambil data terbaru.
            </p>
          </div>
        ) : (
          <>
            {/* ======================================================== */}
            {/* HERO / HEADLINE */}
            {/* ======================================================== */}

            <HeroSection posts={safePosts} ranked={ranked.slice(0, 10)} />

            {/* ======================================================== */}
            {/* BERITA TERBARU */}
            {/* ======================================================== */}

            <NewsGrid posts={safePosts} />

            {/* ======================================================== */}
            {/* VIDEO */}
            {/* ======================================================== */}

            <VideoSection posts={safePosts.filter(post => post.labels?.includes('Video')).slice(0, 9).map(post => ({
              id: post.id, url: post.url, title: post.title, labels: post.labels, images: post.images,
            }))} />

            {/* ======================================================== */}
            {/* BERITA PILIHAN */}
            {/* ======================================================== */}

            <BeritaPilihan posts={safePosts} />

            {/* ======================================================== */}
            {/* KATEGORI */}
            {/* ======================================================== */}

            <CategoryBlocks posts={safePosts} />
          </>
        )}

      </main>

      {/* ================================================================ */}
      {/* FOOTER */}
      {/* ================================================================ */}

      <Footer />
    </div>
  );
}