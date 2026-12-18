// app/api/keep-alive/route.ts

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;

    return NextResponse.json({
      success: true,
      message: "Database Supabase aktif",
      checkedAt: new Date().toISOString(),
    });
  } catch (error) {
    const ref = logError("keep-alive", error);

    return NextResponse.json(
      {
        success: false,
        message: "Gagal menghubungi database",
        ref,
      },
      { status: 500 }
    );
  }
}