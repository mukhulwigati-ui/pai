import React from 'react';
import Link from 'next/link';
import EditorialImage from './EditorialImage';
import { editorialImageSizes } from '@/lib/editorial-images';

// 1. Definisikan interface agar TypeScript mengenali 'posts'
interface NewsGridProps {
  posts: any[];
}

export default function NewsGrid({ posts }: NewsGridProps) {
  if (!posts || posts.length === 0) {
    return <div className="w-full text-center py-10">Belum ada berita.</div>;
  }

  return (
    <div className="mt-10">
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-8">
        {posts.map((post: any) => {
          const img = post.images && post.images.length > 0 
            ? post.images[0].url 
            : undefined;
          
          const date = new Date(post.published).toLocaleDateString('id-ID', { 
            day: 'numeric', month: 'short' 
          });

          const urlObj = new URL(post.url);
          const path = urlObj.pathname; 

          return (
            <Link prefetch={false} href={path} key={post.id} className="group cursor-pointer flex flex-col">
              <div className="w-full aspect-video bg-gray-200 rounded-xl overflow-hidden shadow-sm">
                <EditorialImage
                  sizes={editorialImageSizes.grid}
                  src={img}
                  alt={post.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-350 ease-out"
                />
              </div>

              <h3 className="text-[15px] font-bold text-[#373d45] leading-snug mt-3 line-clamp-2 group-hover:text-orange-600 transition duration-200">
                {post.title}
              </h3>

              <span className="text-xs text-gray-400 font-medium mt-1.5">
                {date}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}