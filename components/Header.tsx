import HeaderClient from './HeaderClient';
import { getPopulatedCategories } from '../lib/blogger-categories';
import { getRankedArticles } from '../lib/article-rankings';

// Render usable category navigation on the server (including mobile and crawlers).
// If the feed temporarily fails, keep Home/search/auth instead of guessing links.
export default async function Header() {
  const [categories, ranked] = await Promise.all([
    getPopulatedCategories().catch(() => []),
    getRankedArticles(),
  ]);
  return <HeaderClient categories={categories}
    trending={ranked.slice(0, 5).map(({ path, title }) => ({ path, title }))} />;
}
