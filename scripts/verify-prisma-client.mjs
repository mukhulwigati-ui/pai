// Dijalankan setelah `prisma generate`. Menggagalkan build jika klien Prisma
// yang dihasilkan tidak aman untuk Cloudflare Workers, supaya masalah
// "new Module (<anonymous>)" tidak bisa lolos ke produksi lagi.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'generated/prisma';
const fail = (msg) => {
  console.error(`verify-prisma-client: ${msg}`);
  process.exit(1);
};

if (!existsSync(join(dir, 'client.ts'))) {
  fail('client.ts tidak ada. Pastikan schema memakai generator "prisma-client" (bukan "prisma-client-js").');
}

const cls = join(dir, 'internal', 'class.ts');
if (!existsSync(cls)) fail('internal/class.ts tidak ada.');
const src = readFileSync(cls, 'utf8');

if (!/query_compiler_(fast|small)_bg\.wasm\?module/.test(src)) {
  fail('klien tidak memuat WASM lewat import "?module" (runtime bukan cloudflare).');
}
if (/new WebAssembly\.Module|wasm-base64/.test(src)) {
  fail('klien mengompilasi WASM saat runtime, dilarang di Cloudflare Workers.');
}

const walk = (d) =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const stale = walk(dir).filter((p) => /wasm-base64|\.(js|mjs)$/.test(p) && !/query_compiler_(fast|small)_bg\.js$/.test(p));
if (stale.length) fail(`ada berkas klien lama: ${stale.join(', ')}`);

console.log('verify-prisma-client: OK (cloudflare runtime, WASM via import ?module).');
