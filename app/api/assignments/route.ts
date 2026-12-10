
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';

/* ============================================================
   KONFIGURASI
============================================================ */

const SCHOOL_LEVEL = 'SD';

const MIN_GRADE = 1;
const MAX_GRADE = 6;

const MIN_JILID = 1;
const MAX_JILID = 8;



/* ============================================================
   HELPER
============================================================ */

function jsonError(message: string, status: number) {
  return NextResponse.json(
    {
      success: false,
      message,
    },
    { status }
  );
}

function isTartiliSubject(subjectName: string) {
  return subjectName
    .trim()
    .toLowerCase()
    .includes('tartili');
}

function isInactive(status?: string | null) {
  const normalized = String(status ?? '')
    .trim()
    .toLowerCase();

  return [
    'nonaktif',
    'tidak aktif',
    'inactive',
    'non active',
  ].includes(normalized);
}

function isValidPositiveInteger(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value > 0
  );
}

function getPrismaErrorCode(error: unknown): string | undefined {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error
  ) {
    return String(
      (error as { code?: unknown }).code ?? ''
    );
  }

  return undefined;
}

/* ============================================================
   INCLUDE DATA PENUGASAN
============================================================ */

const assignmentInclude = {
  teacher: {
    select: {
      id: true,
      identity_number: true,
      fullname: true,
      birth_date: true,
      education: true,
      address: true,
      role: true,
      status: true,
    },
  },

  subject: {
    select: {
      id: true,
      name: true,
      level: true,
    },
  },
} as const;

/* ============================================================
   GET /api/assignments
   AMBIL SEMUA DATA PENUGASAN SD
   HANYA ADMIN
============================================================ */

export async function GET() {
  try {
    const auth = await requireAdmin();

    if (!auth.authorized) {
      return jsonError(
        auth.message || 'Akses ditolak.',
        auth.status || 403
      );
    }

    const assignments = await prisma.assignment.findMany({
      where: {
        subject: {
          level: SCHOOL_LEVEL,
        },
      },

      include: assignmentInclude,

      orderBy: [
        {
          jilid: 'asc',
        },
        {
          className: 'asc',
        },
        {
          id: 'desc',
        },
      ],
    });

    return NextResponse.json(
      {
        success: true,
        total: assignments.length,
        data: assignments,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('GET ASSIGNMENTS ERROR:', error);

    return jsonError(
      'Gagal memuat data penugasan.',
      500
    );
  }
}

/* ============================================================
   POST /api/assignments
   TAMBAH PENUGASAN GURU

   MAPEL REGULER:
   - Menggunakan className
   - Kelas SD 1-6

   MAPEL TARTILI:
   - Menggunakan jilid
   - Jilid 1-8
   - className harus NULL
============================================================ */

export async function POST(request: Request) {
  try {
    /* --------------------------------------------------------
       CEK AUTHORIZATION
    -------------------------------------------------------- */

    const auth = await requireAdmin();

    if (!auth.authorized) {
      return jsonError(
        auth.message || 'Akses ditolak.',
        auth.status || 403
      );
    }

    /* --------------------------------------------------------
       AMBIL BODY
    -------------------------------------------------------- */

    let body: Record<string, unknown>;

    try {
      body = await request.json();
    } catch {
      return jsonError(
        'Format data yang dikirim tidak valid.',
        400
      );
    }

    const teacherId = Number(body?.teacherId);
    const subjectId = Number(body?.subjectId);

    if (
      !isValidPositiveInteger(teacherId) ||
      !isValidPositiveInteger(subjectId)
    ) {
      return jsonError(
        'ID ustadz/ustadzah dan mata pelajaran tidak valid.',
        400
      );
    }

    /* --------------------------------------------------------
       CEK GURU
    -------------------------------------------------------- */

    const teacher = await prisma.teacher.findUnique({
      where: {
        id: teacherId,
      },

      select: {
        id: true,
        fullname: true,
        role: true,
        status: true,
      },
    });

    if (!teacher) {
      return jsonError(
        'Data ustadz/ustadzah tidak ditemukan.',
        404
      );
    }

    if (
      String(teacher.role ?? '').trim().toUpperCase() !==
      'TEACHER'
    ) {
      return jsonError(
        'Akun yang dipilih bukan akun ustadz/ustadzah.',
        400
      );
    }

    if (isInactive(teacher.status)) {
      return jsonError(
        'Ustadz/ustadzah tersebut sedang berstatus Nonaktif.',
        400
      );
    }

    /* --------------------------------------------------------
       CEK MATA PELAJARAN SD
    -------------------------------------------------------- */

    const subject = await prisma.subject.findFirst({
      where: {
        id: subjectId,
        level: SCHOOL_LEVEL,
      },

      select: {
        id: true,
        name: true,
        level: true,
      },
    });

    if (!subject) {
      return jsonError(
        'Mata pelajaran jenjang SD tidak ditemukan.',
        404
      );
    }

    /* --------------------------------------------------------
       TENTUKAN JENIS PENUGASAN
    -------------------------------------------------------- */

    const isTartili = isTartiliSubject(subject.name);

    const rawClassName = body?.className;
    const rawJilid = body?.jilid;

    let className: string | null = null;
    let jilid: number | null = null;

    /* --------------------------------------------------------
       VALIDASI PENUGASAN TARTILI
    -------------------------------------------------------- */

    if (isTartili) {
      if (
        rawClassName !== undefined &&
        rawClassName !== null &&
        String(rawClassName).trim() !== ''
      ) {
        return jsonError(
          'Penugasan Tartili menggunakan jilid, bukan kelas sekolah.',
          400
        );
      }

      jilid = Number(rawJilid);

      if (
        !Number.isInteger(jilid) ||
        jilid < MIN_JILID ||
        jilid > MAX_JILID
      ) {
        return jsonError(
          'Jilid Tartili wajib dipilih dari jilid 1 sampai 8.',
          400
        );
      }
    } else {
      /* ------------------------------------------------------
         VALIDASI PENUGASAN MAPEL REGULER
      ------------------------------------------------------ */

      if (
        rawJilid !== undefined &&
        rawJilid !== null &&
        String(rawJilid).trim() !== ''
      ) {
        return jsonError(
          'Mata pelajaran reguler menggunakan kelas sekolah, bukan jilid.',
          400
        );
      }

      className = String(rawClassName ?? '')
        .trim()
        .toUpperCase();

      if (!className) {
        return jsonError(
          'Kelas wajib dipilih untuk mata pelajaran reguler.',
          400
        );
      }

      /* ------------------------------------------------------
         CEK KELAS SD
      ------------------------------------------------------ */

      const classRoom = await prisma.classRoom.findFirst({
        where: {
          name: className,
          level: SCHOOL_LEVEL,

          grade: {
            gte: MIN_GRADE,
            lte: MAX_GRADE,
          },
        },

        select: {
          id: true,
          name: true,
          level: true,
          grade: true,
          status: true,
        },
      });

      if (!classRoom) {
        return jsonError(
          'Kelas SD yang dipilih tidak ditemukan atau bukan kelas 1–6.',
          404
        );
      }

      if (isInactive(classRoom.status)) {
        return jsonError(
          'Kelas yang dipilih sedang tidak aktif.',
          400
        );
      }

      className = classRoom.name;
    }

    /* --------------------------------------------------------
       CEK DUPLIKAT

       Tartili:
       Guru + Mapel + Jilid

       Reguler:
       Guru + Mapel + Kelas
    -------------------------------------------------------- */

    const settings = await prisma.systemSetting.findFirst({ orderBy: { id: 'asc' }, select: { academicYear: true } });
    const academicYear = settings?.academicYear?.trim() || '';
    if (!/^\d{4}\/\d{4}$/.test(academicYear) || Number(academicYear.slice(5)) !== Number(academicYear.slice(0,4)) + 1) return jsonError('Tahun ajaran aktif belum valid. Periksa Pengaturan sekolah.', 400);

    const duplicateWhere = isTartili
      ? {
          teacherId,
          subjectId,
          jilid: jilid as number,
        }
      : {
          teacherId,
          subjectId,
          className: className as string,
        };

    const existingAssignment =
      await prisma.assignment.findFirst({
        where: { ...duplicateWhere, academicYear },
        select: {
          id: true,
          academicYear: true,
        },
      });

    if (existingAssignment) {
      return jsonError(
        isTartili
          ? `Penugasan Tartili jilid ${jilid} untuk ustadz/ustadzah tersebut sudah ada.`
          : 'Penugasan guru untuk mata pelajaran dan kelas tersebut sudah ada.',
        409
      );
    }

    /* --------------------------------------------------------
       SIMPAN PENUGASAN
    -------------------------------------------------------- */

    const newAssignment = await prisma.assignment.create({
      data: {
        teacherId,
        subjectId,

        className: isTartili
          ? null
          : className,

        jilid: isTartili
          ? jilid
          : null,

        academicYear,
      },

      include: assignmentInclude,
    });

    return NextResponse.json(
      {
        success: true,

        message: isTartili
          ? `Penugasan Tartili jilid ${jilid} berhasil disimpan.`
          : 'Penugasan ustadz/ustadzah berhasil disimpan.',

        data: newAssignment,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    console.error('CREATE ASSIGNMENT ERROR:', error);

    const errorCode = getPrismaErrorCode(error);

    if (errorCode === 'P2002') {
      return jsonError(
        'Penugasan tersebut sudah terdaftar.',
        409
      );
    }

    if (errorCode === 'P2003') {
      return jsonError(
        'Ustadz/ustadzah atau mata pelajaran yang dipilih tidak ditemukan.',
        400
      );
    }

    return jsonError(
      'Gagal menyimpan penugasan ustadz/ustadzah.',
      500
    );
  }
}

/* ============================================================
   DELETE /api/assignments?id=123
   HAPUS SATU DATA PENUGASAN BERDASARKAN ID
   HANYA ADMIN

   Tidak menghapus data guru.
   Tidak menghapus data mata pelajaran.
============================================================ */

export async function DELETE(request: Request) {
  try {
    /* --------------------------------------------------------
       CEK AUTHORIZATION
    -------------------------------------------------------- */

    const auth = await requireAdmin();

    if (!auth.authorized) {
      return jsonError(
        auth.message || 'Akses ditolak.',
        auth.status || 403
      );
    }

    /* --------------------------------------------------------
       AMBIL ID DARI QUERY PARAMETER ATAU BODY
    -------------------------------------------------------- */

    const url = new URL(request.url);

    let rawId: unknown = url.searchParams.get('id');

    if (rawId === null) {
      try {
        const body = await request.json();
        rawId = body?.id;
      } catch {
        rawId = null;
      }
    }

    const assignmentId = Number(rawId);

    if (!isValidPositiveInteger(assignmentId)) {
      return jsonError(
        'ID penugasan tidak valid.',
        400
      );
    }

    /* --------------------------------------------------------
       PASTIKAN PENUGASAN ADA DAN TERMASUK JENJANG SD
    -------------------------------------------------------- */

    const assignment = await prisma.assignment.findFirst({
      where: {
        id: assignmentId,
        subject: {
          level: SCHOOL_LEVEL,
        },
      },

      include: {
        teacher: {
          select: {
            fullname: true,
          },
        },

        subject: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!assignment) {
      return jsonError(
        'Data penugasan tidak ditemukan.',
        404
      );
    }

    /* --------------------------------------------------------
       HAPUS HANYA DATA ASSIGNMENT
    -------------------------------------------------------- */

    await prisma.assignment.delete({
      where: {
        id: assignmentId,
      },
    });

    return NextResponse.json(
      {
        success: true,

        message:
          'Penugasan berhasil dihapus.',

        data: {
          id: assignment.id,
          teacher: assignment.teacher.fullname,
          subject: assignment.subject.name,
          className: assignment.className,
          jilid: assignment.jilid,
        },
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    console.error('DELETE ASSIGNMENT ERROR:', error);

    const errorCode = getPrismaErrorCode(error);

    if (errorCode === 'P2025') {
      return jsonError(
        'Data penugasan sudah tidak ditemukan.',
        404
      );
    }

    return jsonError(
      'Gagal menghapus data penugasan.',
      500
    );
  }
}
