import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// KHUSUS SERVER (komentar, moderasi, metrik kunjungan). Jangan import ke
// Client Component.
//
// Env dibaca saat client dipakai, bukan saat modul dimuat: di Cloudflare
// Workers process.env baru terisi ketika request masuk, dan saat build env
// ini tidak tersedia. Client dibuat per akses di Workers agar tidak ada objek
// I/O yang dibagi lintas request.

const isWorkers =
  typeof navigator !== 'undefined' &&
  navigator.userAgent === 'Cloudflare-Workers';

let cached: SupabaseClient | undefined;

function build(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL belum tersedia di environment runtime.');
  }

  if (!key) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY belum tersedia di environment runtime.');
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getClient(): SupabaseClient {
  if (isWorkers) return build();
  cached ??= build();
  return cached;
}

export const supabaseAdmin = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const client = getClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === 'function' ? value.bind(client) : value;
  },
});
