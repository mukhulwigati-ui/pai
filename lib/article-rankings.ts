import 'server-only';
import { cache } from 'react';
import { createClient } from '@supabase/supabase-js';
import { ARCHIVE_LIMIT, getArchive, hydrateRanks, type RankedPost, type ViewRow } from './blogger-archive';

// Public RLS-scoped counts only, no cookies, service-role key, or user credentials.
// Share rankings across header, hero, sidebar, and popular page in a warm runtime.
const CACHE_MS = 60_000;
let cached: { expires: number; posts: RankedPost[] } | undefined;

async function readRankings() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return [];
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await client.from('artikel_views').select('slug, views')
    .order('views', { ascending: false }).order('slug', { ascending: true })
    .limit(ARCHIVE_LIMIT).abortSignal(AbortSignal.timeout(4000));
  if (error) throw new Error('Statistik artikel belum tersedia.');
  const rows = (data || []) as ViewRow[];
  if (!rows.length) return [];
  return hydrateRanks((await getArchive()).posts, rows);
}

export const getRankedArticles = cache(async (): Promise<RankedPost[]> => {
  if (cached && Date.now() < cached.expires) return cached.posts;
  try {
    const posts = await readRankings();
    cached = { expires: Date.now() + CACHE_MS, posts };
    return posts;
  } catch { return []; }
});
