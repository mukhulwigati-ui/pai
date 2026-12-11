import "dotenv/config";
import { defineConfig, env } from "@prisma/config";

const directUrl = env("DIRECT_URL");
if (process.env.VERCEL_ENV === "preview") {
  const expectedProject = "awwojypleicaxzwwdwnn";
  for (const key of ["DIRECT_URL", "DATABASE_URL"] as const) {
    const url = new URL(env(key));
    if (decodeURIComponent(url.username) !== "postgres." + expectedProject ||
        !url.hostname.endsWith(".pooler.supabase.com") ||
        url.searchParams.get("schema") !== "pai_test") {
      throw new Error("Unsafe preview database configuration: " + key + " must target pai-testing / pai_test");
    }
  }
}

export default defineConfig({
  schema: "prisma/schema.prisma",

  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },

  datasource: {
    url: directUrl,
  },
});