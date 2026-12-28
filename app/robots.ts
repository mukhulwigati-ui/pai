import type { MetadataRoute } from "next";

// ============================================================================
// CONFIG
// ============================================================================

import { SITE_URL } from "../lib/seo";

// ============================================================================
// ROBOTS.TXT
// ============================================================================

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",

        // Semua halaman publik boleh dirayapi
        allow: "/",

        // Halaman internal / sistem tidak perlu masuk Google
        disallow: [
          "/api/",
          "/admin",
          "/dashboard",
          "/auth",
          // Login/search can be crawled to see their noindex directive.
          // Do not block /_next/static or /_next/image: Google needs rendered assets.
        ],
      },
    ],

    // Sitemap utama Senyum.or.id
    sitemap: `${SITE_URL}/sitemap.xml`,

    // Menegaskan host utama
    host: SITE_URL,
  };
}