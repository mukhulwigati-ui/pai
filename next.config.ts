import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Worker Cloudflare hanya perlu satu WASM query compiler Prisma (yang ada di
  // generated/prisma). Paket CLI/dev berikut membawa puluhan MB WASM tidak
  // terpakai dan membuat bundel Worker melebihi batas ukuran.
  outputFileTracingExcludes: {
    "*": [
      "node_modules/prisma/**",
      "node_modules/@prisma/dev/**",
      "node_modules/@prisma/studio-core/**",
      "node_modules/@electric-sql/**",
      "node_modules/miniflare/**",
      "node_modules/wrangler/**",
      "node_modules/workerd/**",
      "node_modules/@cloudflare/workerd-*/**",
      "node_modules/@esbuild/**",
      "node_modules/typescript/**",
      // OG image sudah statis (app/opengraph-image.png): @vercel/og, resvg, yoga tidak dipakai runtime.
      "node_modules/next/dist/compiled/@vercel/og/**",
    ],
  },
};

export default nextConfig;
