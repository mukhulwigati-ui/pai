import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';

/* ============================================================
   KONFIGURASI
============================================================ */

const SCHOOL_LEVEL = 'SD';

function normalizeIds(
  value: unknown
): number[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const ids = value
    .filter(item => typeof item === 'number' || (typeof item === 'string' && /^\d+$/.test(item.trim())))
    .map(item => Number(item))
    .filter(
      (item) =>
        Number.isSafeInteger(item) &&
        item > 0
    );

  return [
    ...new Set(ids),
  ];
}

/* ============================================================
   POST /api/subjects/bulk-delete
   HAPUS BANYAK MATA PELAJARAN
   HANYA ADMIN
============================================================ */

export async function POST(
  request: Request
) {
  const auth = await requireAdmin();
  if (!auth.authorized) return NextResponse.json({ success: false, message: auth.message }, { status: auth.status });

  try {
    const body =
      await request.json();

    const ids =
      normalizeIds(
        body?.ids
      );

    /* --------------------------------------------------------
       VALIDASI
    -------------------------------------------------------- */

    if (!Array.isArray(body?.ids) || body.ids.some((item: unknown) => normalizeIds([item]).length !== 1) || ids.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Tidak ada mata pelajaran yang dipilih.',
        },
        {
          status: 400,
        }
      );
    }

    /* --------------------------------------------------------
       CEK DATA YANG AKAN DIHAPUS

       Hanya mapel jenjang SD yang boleh diproses.
    -------------------------------------------------------- */

    const subjects =
      await prisma.subject.findMany(
        {
          where: {
            id: {
              in: ids,
            },

            level:
              SCHOOL_LEVEL,
          },

          select: {
            id: true,
            name: true,
            level: true,
          },
        }
      );

    if (
      subjects.length === 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Tidak ada mata pelajaran jenjang SD yang ditemukan untuk dihapus.',
        },
        {
          status: 404,
        }
      );
    }

    const validIds =
      subjects.map(
        (subject) =>
          subject.id
      );

    /* --------------------------------------------------------
       HAPUS
    -------------------------------------------------------- */

    const result = await prisma.$transaction(async tx => {
      const deleted = await tx.subject.deleteMany({
        where: {
          id: { in: validIds },
          level: SCHOOL_LEVEL,
          assessments: { none: {} },
          cps: { none: {} },
          assignments: { none: {} },
        },
      });
      if (deleted.count !== validIds.length || validIds.length !== ids.length) throw new Error('SUBJECT_DELETE_CONFLICT');
      return deleted;
    }, { isolationLevel: 'Serializable' });

    return NextResponse.json(
      {
        success: true,

        message:
          `Berhasil menghapus ${result.count} mata pelajaran.`,

        deleted:
          result.count,

        requested:
          ids.length,

        data:
          subjects,
      },
      {
        status: 200,
      }
    );
  } catch (
    error: unknown
  ) {
    console.error(
      'POST /api/subjects/bulk-delete ERROR:',
      error
    );

    if (error instanceof Error && error.message === 'SUBJECT_DELETE_CONFLICT') return NextResponse.json({ success: false, message: 'Penghapusan dibatalkan: mata pelajaran masih digunakan atau tidak tersedia.' }, { status: 409 });
    const prismaError =
      error as {
        code?: string;
      };

    /*
     * Foreign key constraint.
     *
     * Misalnya mata pelajaran masih dipakai:
     * - Assignment
     * - CP
     * - TP
     * - data akademik lainnya
     */
    if (
      prismaError?.code ===
      'P2003'
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Sebagian mata pelajaran tidak dapat dihapus karena masih digunakan oleh data akademik lainnya.',
        },
        {
          status: 409,
        }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message:
          'Gagal melakukan hapus massal mata pelajaran.',
      },
      {
        status: 500,
      }
    );
  }
}