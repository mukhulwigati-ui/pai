import { permanentRedirect } from 'next/navigation';
import { categoryPath, decodeCategoryLabel, pageNumber } from '../../../../lib/seo';

interface CategoryProps {
  params: Promise<{ label: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function LegacyCategory({ params, searchParams }: CategoryProps) {
  const { label } = await params;
  const page = pageNumber((await searchParams).page);
  // Preserve legacy Blogger tag links and use one canonical category route.
  permanentRedirect(categoryPath(decodeCategoryLabel(label), page));
}
