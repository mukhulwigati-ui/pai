import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRoles, requireAdmin } from '@/lib/auth';

/* ============================================================
   KONFIGURASI
============================================================ */



const SCHOOL_LEVEL = 'SD';

/* ============================================================
   TYPE JWT
============================================================ */

type JwtPayload = {
  id: number;
  identity_number: string;
  fullname: string;
  role: string;
};

/* ============================================================
   TYPE PARAMS
============================================================ */

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

/* ============================================================
   HELPER: TOKEN
============================================================ */

function getTokenFromRequest(
  request: Request
): string | null {
  const cookieHeader =
    request.headers.get('cookie') || '';

  const tokenMatch =
    cookieHeader.match(
      /(?:^|;\s*)token=([^;]+)/
    );

  if (!tokenMatch) {
    return null;
  }

  try {
    return decodeURIComponent(
      tokenMatch[1]
    );
  } catch {
    return tokenMatch[1];
  }
}

/* ============================================================
   HELPER: VERIFIKASI USER
   ADMIN + TEACHER BOLEH MEMBACA
============================================================ */

async function verifyUser(request: Request) {
  const auth = await requireRoles(['ADMIN', 'TEACHER']);
  return auth.authorized ? { success: true as const, user: auth.user } : { success: false as const, response: NextResponse.json({success:false,message:auth.message},{status:auth.status}) };
}
async function verifyAdmin(request: Request) {
  const auth = await requireAdmin();
  return auth.authorized ? { success: true as const, user: auth.user } : { success: false as const, response: NextResponse.json({success:false,message:auth.message},{status:auth.status}) };
}
/* ============================================================
   HELPER: ID
============================================================ */

async function getSubjectId(
  context: RouteContext
) {
  const { id } =
    await context.params;

  const subjectId =
    Number(id);

  if (
    !Number.isInteger(
      subjectId
    ) ||
    subjectId <= 0
  ) {
    return null;
  }

  return subjectId;
}

/* ============================================================
   HELPER: NORMALISASI NAMA
============================================================ */

function normalizeSubjectName(
  value: unknown
) {
  return String(
    value ?? ''
  )
    .trim()
    .replace(/\s+/g, ' ');
}

/* ============================================================
   GET /api/subjects/[id]
   AMBIL SATU MATA PELAJARAN
============================================================ */

export async function GET(
  request: Request,
  context: RouteContext
) {
  const auth = await verifyUser(request);

  if (!auth.success) {
    return auth.response;
  }

  try {
    const subjectId =
      await getSubjectId(
        context
      );

    if (!subjectId) {
      return NextResponse.json(
        {
          success: false,
          message:
            'ID mata pelajaran tidak valid.',
        },
        {
          status: 400,
        }
      );
    }

    const subject =
      await prisma.subject.findFirst(
        {
          where: {
            id: subjectId,
            level:
              SCHOOL_LEVEL,
          },
        }
      );

    if (!subject) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Mata pelajaran tidak ditemukan.',
        },
        {
          status: 404,
        }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: subject,
      },
      {
        status: 200,
      }
    );
  } catch (error) {
    console.error(
      'GET /api/subjects/[id] ERROR:',
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          'Gagal memuat mata pelajaran.',
      },
      {
        status: 500,
      }
    );
  }
}

/* ============================================================
   PUT /api/subjects/[id]
   UPDATE MATA PELAJARAN
   HANYA ADMIN
============================================================ */

export async function PUT(
  request: Request,
  context: RouteContext
) {
  const auth = await verifyAdmin(request);

  if (!auth.success) {
    return auth.response;
  }

  try {
    const subjectId =
      await getSubjectId(
        context
      );

    if (!subjectId) {
      return NextResponse.json(
        {
          success: false,
          message:
            'ID mata pelajaran tidak valid.',
        },
        {
          status: 400,
        }
      );
    }

    /* --------------------------------------------------------
       CEK DATA
    -------------------------------------------------------- */

    const existingSubject =
      await prisma.subject.findFirst(
        {
          where: {
            id: subjectId,
            level:
              SCHOOL_LEVEL,
          },
        }
      );

    if (!existingSubject) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Mata pelajaran tidak ditemukan.',
        },
        {
          status: 404,
        }
      );
    }

    const body =
      await request.json();

    const name =
      normalizeSubjectName(
        body?.name
      );

    const level =
      SCHOOL_LEVEL;

    /* --------------------------------------------------------
       VALIDASI
    -------------------------------------------------------- */

    if (!name) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Nama mata pelajaran wajib diisi.',
        },
        {
          status: 400,
        }
      );
    }

    /* --------------------------------------------------------
       CEK DUPLIKAT
    -------------------------------------------------------- */

    const duplicate =
      await prisma.subject.findFirst(
        {
          where: {
            name,
            level,

            NOT: {
              id: subjectId,
            },
          },
        }
      );

    if (duplicate) {
      return NextResponse.json(
        {
          success: false,
          message:
            `Mata pelajaran "${name}" sudah terdaftar.`,
        },
        {
          status: 409,
        }
      );
    }

    /* --------------------------------------------------------
       UPDATE
    -------------------------------------------------------- */

    const updatedSubject =
      await prisma.subject.update(
        {
          where: {
            id: subjectId,
          },

          data: {
            name,
            level,
          },
        }
      );

    return NextResponse.json(
      {
        success: true,
        message:
          'Mata pelajaran berhasil diperbarui.',
        data:
          updatedSubject,
      },
      {
        status: 200,
      }
    );
  } catch (error: unknown) {
    console.error(
      'PUT /api/subjects/[id] ERROR:',
      error
    );

    const prismaError =
      error as {
        code?: string;
      };

    if (
      prismaError?.code ===
      'P2002'
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Mata pelajaran tersebut sudah terdaftar.',
        },
        {
          status: 409,
        }
      );
    }

    if (
      prismaError?.code ===
      'P2025'
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Mata pelajaran tidak ditemukan.',
        },
        {
          status: 404,
        }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message:
          'Gagal memperbarui mata pelajaran.',
      },
      {
        status: 500,
      }
    );
  }
}

/* ============================================================
   DELETE /api/subjects/[id]
   HAPUS SATU MATA PELAJARAN
   HANYA ADMIN
============================================================ */

export async function DELETE(
  request: Request,
  context: RouteContext
) {
  const auth = await verifyAdmin(request);

  if (!auth.success) {
    return auth.response;
  }

  try {
    const subjectId =
      await getSubjectId(
        context
      );

    if (!subjectId) {
      return NextResponse.json(
        {
          success: false,
          message:
            'ID mata pelajaran tidak valid.',
        },
        {
          status: 400,
        }
      );
    }

    /* --------------------------------------------------------
       CEK DATA
    -------------------------------------------------------- */

    const existingSubject =
      await prisma.subject.findFirst(
        {
          where: {
            id: subjectId,
            level:
              SCHOOL_LEVEL,
          },
        }
      );

    if (!existingSubject) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Mata pelajaran tidak ditemukan.',
        },
        {
          status: 404,
        }
      );
    }

    /* --------------------------------------------------------
       DELETE
    -------------------------------------------------------- */

    const deleted = await prisma.subject.deleteMany(
      {
        where: {
          id: subjectId,
          assessments: { none: {} }, cps: { none: {} }, assignments: { none: {} },
        },
      }
    );
    if (!deleted.count) return NextResponse.json({success:false,message:'Mata pelajaran masih digunakan atau sudah tidak tersedia.'},{status:409});

    return NextResponse.json(
      {
        success: true,

        message:
          `Mata pelajaran "${existingSubject.name}" berhasil dihapus.`,

        deleted:
          existingSubject,
      },
      {
        status: 200,
      }
    );
  } catch (error: unknown) {
    console.error(
      'DELETE /api/subjects/[id] ERROR:',
      error
    );

    const prismaError =
      error as {
        code?: string;
      };

    /*
     * Subject masih dipakai oleh:
     * Assignment,
     * CP,
     * atau data akademik lain.
     */
    if (
      prismaError?.code ===
      'P2003'
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Mata pelajaran tidak dapat dihapus karena masih digunakan oleh data akademik lainnya.',
        },
        {
          status: 409,
        }
      );
    }

    if (
      prismaError?.code ===
      'P2025'
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Mata pelajaran tidak ditemukan.',
        },
        {
          status: 404,
        }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message:
          'Gagal menghapus mata pelajaran.',
      },
      {
        status: 500,
      }
    );
  }
}