import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRoles, requireAdmin } from '@/lib/auth';

/* ============================================================
   GET /api/subjects
============================================================ */

export async function GET(request: Request) {
  const auth = await requireRoles(['ADMIN', 'TEACHER']);
  if (!auth.authorized) return NextResponse.json({success:false,message:auth.message},{status:auth.status});

  try {
    const url = new URL(request.url);
    const level = url.searchParams.get('level');

    // Jika ada filter level (SMP/SMA), ambil berdasarkan level tersebut
    const whereCondition = level ? { level: level.toUpperCase() } : {};

    const subjects = await prisma.subject.findMany({
      where: whereCondition,
      orderBy: { name: 'asc' },
    });

    return NextResponse.json({ success: true, data: subjects }, { status: 200 });
  } catch (error) {
    console.error('GET /api/subjects ERROR:', error);
    return NextResponse.json({ success: false, message: 'Gagal memuat mata pelajaran.' }, { status: 500 });
  }
}

/* ============================================================
   POST /api/subjects
============================================================ */

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (!auth.authorized) return NextResponse.json({success:false,message:auth.message},{status:auth.status});

  try {
    const body = await request.json();
    const name = String(body.name ?? '').trim();
    const level = String(body.level ?? 'SMP').trim().toUpperCase();

    if (!name) {
      return NextResponse.json(
        { success: false, message: 'Nama mata pelajaran wajib diisi.' },
        { status: 400 }
      );
    }

    // Cek duplikat mapel berdasarkan nama DAN level jenjangnya
    const existingSubject = await prisma.subject.findFirst({
      where: { name, level },
    });

    if (existingSubject) {
      return NextResponse.json(
        { success: false, message: `Mata pelajaran "${name}" untuk jenjang ${level} sudah terdaftar.` },
        { status: 409 }
      );
    }

    // Simpan mapel dengan menyertakan level jenjang
    const newSubject = await prisma.subject.create({
      data: { name, level },
    });

    return NextResponse.json(
      { success: true, message: 'Mata pelajaran berhasil ditambahkan.', data: newSubject },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('POST /api/subjects ERROR:', error);
    return NextResponse.json(
      { success: false, message: 'Gagal menyimpan mata pelajaran.' },
      { status: 500 }
    );
  }
}