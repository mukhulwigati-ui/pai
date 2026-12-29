import HeaderClient from './HeaderClient';
import { getPopulatedCategories } from '../lib/blogger-categories';

// Render usable category navigation on the server (including mobile and crawlers).
// If the feed temporarily fails, keep Home/search/auth instead of guessing links.
export default async function Header() {
  let categories: string[] = [];
  try {
    categories = await getPopulatedCategories();
  } catch (error) {
    console.error('Kategori navigasi belum tersedia:', error);
  }
  return <HeaderClient categories={categories} />;
}
