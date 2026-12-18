import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// Pemeriksaan kesehatan runtime. Hanya mengembalikan true/false: tidak pernah
// menampilkan nilai atau nama variabel environment.
export async function GET() {
  const env = Boolean(
    process.env.DATABASE_URL &&
      process.env.JWT_SECRET &&
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  let db = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    db = true;
  } catch (error) {
    logError("health.db", error);
  }

  let supabase = false;
  try {
    const { error } = await supabaseAdmin.from("senyum_comments").select("id").limit(1);
    supabase = !error;
    if (error) logError("health.supabase", error);
  } catch (error) {
    logError("health.supabase", error);
  }

  const ok = env && db && supabase;
  return NextResponse.json({ ok, env, db, supabase }, { status: ok ? 200 : 503 });
}
