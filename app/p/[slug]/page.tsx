import React from 'react';
import Header from '../../../components/Header';
import Footer from '../../../components/Footer';
import { getPageByPath } from '../../../lib/blogger';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { publicMetadata, staticPath, summaryText } from '../../../lib/seo';

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function getStaticPage(slug: string) {
  const plainSlug = slug.replace(/\.html$/i, '');
  const pageData = await getPageByPath(`/p/${plainSlug}`) ?? await getPageByPath(`/p/${plainSlug}.html`);
  if (!pageData) notFound();
  return pageData;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const page = await getStaticPage(slug);
  return publicMetadata(page.title, summaryText(page.content) || `${page.title} | Senyum.or.id`, staticPath(slug));
}

export default async function StaticPage({ params }: PageProps) {
  const { slug } = await params;
  const pageData = await getStaticPage(slug);

  return (
    <div className="min-h-screen bg-gray-50 font-sans text-[#373d45]">
      <Header />

      <main className="max-w-[800px] mx-auto px-4 py-12 bg-white my-8 rounded-2xl shadow-xs border border-gray-100">
        <h1 className="text-3xl font-black text-gray-950 mb-6 border-b border-gray-100 pb-4">
          {pageData.title}
        </h1>
        
        {/* Render konten HTML bawaan Blogger secara aman */}
        <div 
          className="prose prose-orange max-w-none text-gray-800 leading-relaxed 
            [&_p]:mb-4 [&_a]:text-orange-600 [&_a]:underline hover:[&_a]:text-orange-700"
          dangerouslySetInnerHTML={{ __html: pageData.content }}
        />
      </main>

      <Footer />
    </div>
  );
}