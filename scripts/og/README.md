OG image di `app/opengraph-image.png` dibuat statis supaya Worker Cloudflare tidak
perlu membawa @vercel/og + resvg.wasm (~0,6 MiB gzip). Untuk merender ulang setelah
mengubah `og.tsx`:

    mkdir .og-tmp && cp scripts/og/* .og-tmp/ && npx tsx --tsconfig .og-tmp/tsconfig.json .og-tmp/render.mts app/opengraph-image.png; rm -rf .og-tmp
