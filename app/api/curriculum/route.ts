import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const revalidate = 0;

/* ============================================================
   KONFIGURASI KURIKULUM SD
============================================================ */

const SCHOOL_LEVEL = 'SD';

const VALID_GRADES = [1, 2, 3, 4, 5, 6];
const VALID_SEMESTERS = [1, 2];

const MIN_TARTILI_JILID = 1;
const MAX_TARTILI_JILID = 8;

const MAX_CP_DESCRIPTION_LENGTH = 5000;
const MAX_TP_DESCRIPTION_LENGTH = 2000;

/* ============================================================
   RESPONSE
============================================================ */

function errorResponse(message: string, status = 400) {
  return NextResponse.json(
    {
      success: false,
      message,
    },
    { status }
  );
}

function successResponse(
  message: string,
  data?: unknown,
  status = 200
) {
  return NextResponse.json(
    {
      success: true,
      message,
      ...(data !== undefined ? { data } : {}),
    },
    { status }
  );
}

/* ============================================================
   VALIDATION HELPERS
============================================================ */

function normalizeDescription(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }

  // Pertahankan baris baru agar paragraf tidak menyatu.
  return value
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .trim();
}

function toPositiveInteger(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') {
    return null;
  }

  if (
    typeof value === 'string' &&
    !/^[1-9]\d*$/.test(value.trim())
  ) {
    return null;
  }

  const numberValue = Number(value);

  if (
    !Number.isSafeInteger(numberValue) ||
    numberValue <= 0
  ) {
    return null;
  }

  return numberValue;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isTartili(name: string): boolean {
  return name.trim().toLowerCase() === 'tartili';
}

function getAction(value: unknown): string {
  return String(value ?? '').trim().toUpperCase();
}

function getType(value: unknown): string {
  return String(value ?? '').trim().toUpperCase();
}

/* ============================================================
   LABEL TARTILI
============================================================ */

function getTartiliLabel(jilid: number): string {
  if (jilid === 7) {
    return 'Gharib';
  }

  if (jilid === 8) {
    return 'Tahsin';
  }

  return `Jilid ${jilid}`;
}

/* ============================================================
   FORMAT CP
============================================================ */

function formatCP<T extends {
  subject: {
    name: string;
  };
  grade: number;
}>(cp: T) {
  const tartili = isTartili(cp.subject.name);

  return {
    ...cp,
    grouping: tartili ? 'JILID' : 'KELAS',
    jilid: tartili ? cp.grade : null,
    jilidLabel: tartili
      ? getTartiliLabel(cp.grade)
      : null,
  };
}

/* ============================================================
   ERROR DATABASE
============================================================ */

function getErrorCode(error: unknown): string | null {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
  ) {
    return error.code;
  }

  return null;
}

function databaseError(error: unknown) {
  const code = getErrorCode(error);

  if (code === 'P2021' || code === 'P2022') {
    return errorResponse(
      'Struktur database kurikulum atau halaqah belum sesuai. Periksa schema Prisma dan jalankan migrasi database yang diperlukan.',
      503
    );
  }

  return null;
}

/* ============================================================
   CREATE SUBJECT CODE
============================================================ */

function createSubjectCode(subjectName: string): string {
  const cleanName = subjectName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();

  return cleanName.substring(0, 3) || 'MPL';
}

/* ============================================================
   SCOPE CP KHUSUS SD
============================================================ */

/**
 * ATURAN:
 *
 * Mata pelajaran biasa:
 * Kelas 1 sampai 6.
 *
 * Tartili:
 * Jilid 1 sampai 8 saja.
 *
 * Jilid 7 = Gharib.
 * Jilid 8 = Tahsin.
 * Jilid 9 sampai 20 tidak digunakan.
 */
function sdCpScope() {
  return {
    subject: {
      level: SCHOOL_LEVEL,
    },

    semester: {
      in: VALID_SEMESTERS,
    },

    OR: [
      {
        subject: {
          name: {
            equals: 'Tartili',
            mode: 'insensitive' as const,
          },
        },
        grade: {
          gte: MIN_TARTILI_JILID,
          lte: MAX_TARTILI_JILID,
        },
      },

      {
        NOT: {
          subject: {
            name: {
              equals: 'Tartili',
              mode: 'insensitive' as const,
            },
          },
        },
        grade: {
          in: VALID_GRADES,
        },
      },
    ],
  };
}

/* ============================================================
   GENERATE CP CODE
============================================================ */

/**
 * Contoh:
 *
 * CP-FIK-K1-S1-01
 * CP-FIK-K1-S1-02
 *
 * Tartili:
 *
 * CP-TAR-J1-S1-01
 * CP-TAR-J7-S1-01
 * CP-TAR-J8-S1-01
 */
async function generateCPCode(
  subjectId: number,
  subjectCode: string,
  grade: number,
  semester: number,
  tartili = false
): Promise<string> {
  const prefix =
    `CP-${subjectCode}-${tartili ? 'J' : 'K'}${grade}-S${semester}-`;

  const existingCPs = await prisma.cP.findMany({
    where: {
      subjectId,
      grade,
      semester,
      code: {
        startsWith: prefix,
      },
    },

    select: {
      code: true,
    },
  });

  let highestSequence = 0;

  for (const cp of existingCPs) {
    const sequenceString = cp.code.slice(prefix.length);

    if (!/^\d+$/.test(sequenceString)) {
      continue;
    }

    const sequence = Number(sequenceString);

    if (
      Number.isSafeInteger(sequence) &&
      sequence > highestSequence
    ) {
      highestSequence = sequence;
    }
  }

  return `${prefix}${String(highestSequence + 1).padStart(2, '0')}`;
}

/* ============================================================
   GENERATE TP CODE
============================================================ */

/**
 * Contoh:
 *
 * TP-CP-FIK-K1-S1-01-01
 * TP-CP-FIK-K1-S1-01-02
 */
async function generateTPCode(
  cpId: number,
  parentCPCode: string
): Promise<string> {
  const prefix = `TP-${parentCPCode}-`;

  const existingTPs = await prisma.tP.findMany({
    where: {
      cpId,
      code: {
        startsWith: prefix,
      },
    },

    select: {
      code: true,
    },
  });

  let highestSequence = 0;

  for (const tp of existingTPs) {
    const sequenceString = tp.code.slice(prefix.length);

    if (!/^\d+$/.test(sequenceString)) {
      continue;
    }

    const sequence = Number(sequenceString);

    if (
      Number.isSafeInteger(sequence) &&
      sequence > highestSequence
    ) {
      highestSequence = sequence;
    }
  }

  return `${prefix}${String(highestSequence + 1).padStart(2, '0')}`;
}

/* ============================================================
   FIND CP KHUSUS SD
============================================================ */

async function findSdCP(cpId: number) {
  return prisma.cP.findFirst({
    where: {
      id: cpId,
      ...sdCpScope(),
    },

    include: {
      subject: true,

      tps: {
        orderBy: {
          id: 'asc',
        },
      },
    },
  });
}

/* ============================================================
   GET /api/curriculum
============================================================ */

export async function GET() {
  try {
    const auth = await requireAdmin();

    if (!auth.authorized) {
      return NextResponse.json(
        {
          success: false,
          message: auth.message,
        },
        {
          status: auth.status,
        }
      );
    }

    const cps = await prisma.cP.findMany({
      where: sdCpScope(),

      include: {
        subject: {
          select: {
            id: true,
            name: true,
            level: true,
          },
        },

        tps: {
          orderBy: {
            id: 'asc',
          },
        },
      },

      orderBy: [
        { grade: 'asc' },
        { semester: 'asc' },
        { subjectId: 'asc' },
        { id: 'asc' },
      ],
    });

    return NextResponse.json(
      {
        success: true,
        total: cps.length,
        data: cps.map(cp => formatCP(cp)),
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    console.error('GET /api/curriculum ERROR:', error);

    const schemaError = databaseError(error);

    if (schemaError) {
      return schemaError;
    }

    return errorResponse(
      'Gagal memuat data kurikulum.',
      500
    );
  }
}

/* ============================================================
   POST /api/curriculum
============================================================ */

export async function POST(request: Request) {
  try {
    /* AUTH */
    const auth = await requireAdmin();

    if (!auth.authorized) {
      return NextResponse.json(
        {
          success: false,
          message: auth.message,
        },
        {
          status: auth.status,
        }
      );
    }

    /* PARSE BODY */
    let parsedBody: unknown;

    try {
      parsedBody = await request.json();
    } catch {
      return errorResponse('JSON tidak valid.');
    }

    if (!isObject(parsedBody)) {
      return errorResponse(
        'Data permintaan harus berupa objek.'
      );
    }

    const body = parsedBody;
    const action = getAction(body.action);
    const type = getType(body.type);

    /* ========================================================
       CREATE CP
    ======================================================== */

    if (action === 'CREATE_CP') {
      const numericSubjectId = toPositiveInteger(body.subjectId);

      const numericGrade = toPositiveInteger(
        body.jilid ?? body.grade
      );

      const numericSemester =
        body.semester === undefined || body.semester === null
          ? 1
          : toPositiveInteger(body.semester);

      const cleanDescription = normalizeDescription(
        body.description
      );

      if (!numericSubjectId) {
        return errorResponse(
          'Mata pelajaran wajib dipilih.'
        );
      }

      if (!numericGrade) {
        return errorResponse(
          'Pilih tingkat kelas atau jilid yang valid.'
        );
      }

      if (
        !numericSemester ||
        !VALID_SEMESTERS.includes(numericSemester)
      ) {
        return errorResponse(
          'Semester tidak valid. Pilih Semester 1 atau Semester 2.'
        );
      }

      if (!cleanDescription) {
        return errorResponse(
          'Deskripsi Capaian Pembelajaran wajib diisi.'
        );
      }

      if (
        cleanDescription.length >
        MAX_CP_DESCRIPTION_LENGTH
      ) {
        return errorResponse(
          `Deskripsi Capaian Pembelajaran maksimal ${MAX_CP_DESCRIPTION_LENGTH} karakter.`
        );
      }

      const subject = await prisma.subject.findFirst({
        where: {
          id: numericSubjectId,
          level: SCHOOL_LEVEL,
        },

        select: {
          id: true,
          name: true,
          level: true,
        },
      });

      if (!subject) {
        return errorResponse(
          'Mata pelajaran jenjang SD tidak ditemukan.',
          404
        );
      }

      const tartili = isTartili(subject.name);

      /* VALIDASI TARTILI 1–8 */
      if (
        tartili &&
        (
          numericGrade < MIN_TARTILI_JILID ||
          numericGrade > MAX_TARTILI_JILID
        )
      ) {
        return errorResponse(
          'Jilid Tartili hanya tersedia dari jilid 1 sampai 8. Jilid 7 adalah Gharib dan jilid 8 adalah Tahsin.'
        );
      }

      /* VALIDASI KELAS BIASA 1–6 */
      if (
        !tartili &&
        !VALID_GRADES.includes(numericGrade)
      ) {
        return errorResponse(
          'Tingkat kelas tidak valid. Pilih kelas 1 sampai 6.'
        );
      }

      /* JILID KHUSUS TARTILI */
      if (!tartili && body.jilid !== undefined) {
        return errorResponse(
          'Parameter jilid hanya digunakan untuk mata pelajaran Tartili.'
        );
      }

      if (
        tartili &&
        body.jilid !== undefined &&
        body.grade !== undefined &&
        toPositiveInteger(body.grade) !== numericGrade
      ) {
        return errorResponse(
          'Nilai grade dan jilid Tartili harus sama.'
        );
      }

      const subjectCode = createSubjectCode(subject.name);

      const generatedCode = await generateCPCode(
        numericSubjectId,
        subjectCode,
        numericGrade,
        numericSemester,
        tartili
      );

      const newCP = await prisma.cP.create({
        data: {
          code: generatedCode,
          description: cleanDescription,
          subjectId: numericSubjectId,
          grade: numericGrade,
          semester: numericSemester,
        },

        include: {
          subject: {
            select: {
              id: true,
              name: true,
              level: true,
            },
          },

          tps: true,
        },
      });

      const label = tartili
        ? getTartiliLabel(numericGrade)
        : `Kelas ${numericGrade}`;

      return successResponse(
        `CP ${subject.name} ${label} Semester ${numericSemester} berhasil ditambahkan.`,
        formatCP(newCP),
        201
      );
    }

    /* ========================================================
       CREATE TP
    ======================================================== */

    if (action === 'CREATE_TP') {
      const numericCPId = toPositiveInteger(body.cpId);

      const cleanDescription = normalizeDescription(
        body.description
      );

      if (!numericCPId) {
        return errorResponse(
          'Capaian Pembelajaran induk wajib dipilih.'
        );
      }

      if (!cleanDescription) {
        return errorResponse(
          'Deskripsi Tujuan Pembelajaran wajib diisi.'
        );
      }

      if (
        cleanDescription.length >
        MAX_TP_DESCRIPTION_LENGTH
      ) {
        return errorResponse(
          `Deskripsi Tujuan Pembelajaran maksimal ${MAX_TP_DESCRIPTION_LENGTH} karakter.`
        );
      }

      const parentCP = await findSdCP(numericCPId);

      if (!parentCP) {
        return errorResponse(
          'Capaian Pembelajaran jenjang SD tidak ditemukan atau jilid Tartili sudah tidak berlaku.',
          404
        );
      }

      const generatedTPCode = await generateTPCode(
        numericCPId,
        parentCP.code
      );

      const newTP = await prisma.tP.create({
        data: {
          code: generatedTPCode,
          description: cleanDescription,
          cpId: numericCPId,
        },
      });

      return successResponse(
        'Tujuan Pembelajaran (TP) berhasil ditambahkan.',
        newTP,
        201
      );
    }

    /* ========================================================
       UPDATE CP / TP
    ======================================================== */

    if (action === 'UPDATE') {
      const numericId = toPositiveInteger(body.id);

      const cleanDescription = normalizeDescription(
        body.description
      );

      if (!numericId) {
        return errorResponse('ID data tidak valid.');
      }

      if (!cleanDescription) {
        return errorResponse(
          'Deskripsi tidak boleh kosong.'
        );
      }

      /* UPDATE CP */
      if (type === 'CP') {
        if (
          cleanDescription.length >
          MAX_CP_DESCRIPTION_LENGTH
        ) {
          return errorResponse(
            `Deskripsi Capaian Pembelajaran maksimal ${MAX_CP_DESCRIPTION_LENGTH} karakter.`
          );
        }

        const existingCP = await findSdCP(numericId);

        if (!existingCP) {
          return errorResponse(
            'Capaian Pembelajaran jenjang SD tidak ditemukan.',
            404
          );
        }

        const updated = await prisma.cP.update({
          where: {
            id: numericId,
          },

          data: {
            description: cleanDescription,
          },

          include: {
            subject: {
              select: {
                id: true,
                name: true,
                level: true,
              },
            },

            tps: {
              orderBy: {
                id: 'asc',
              },
            },
          },
        });

        return successResponse(
          'Capaian Pembelajaran berhasil diperbarui.',
          formatCP(updated)
        );
      }

      /* UPDATE TP */
      if (type === 'TP') {
        if (
          cleanDescription.length >
          MAX_TP_DESCRIPTION_LENGTH
        ) {
          return errorResponse(
            `Deskripsi Tujuan Pembelajaran maksimal ${MAX_TP_DESCRIPTION_LENGTH} karakter.`
          );
        }

        const existingTP = await prisma.tP.findFirst({
          where: {
            id: numericId,

            cp: {
              ...sdCpScope(),
            },
          },

          select: {
            id: true,
          },
        });

        if (!existingTP) {
          return errorResponse(
            'Tujuan Pembelajaran jenjang SD tidak ditemukan.',
            404
          );
        }

        const updated = await prisma.tP.update({
          where: {
            id: numericId,
          },

          data: {
            description: cleanDescription,
          },
        });

        return successResponse(
          'Tujuan Pembelajaran berhasil diperbarui.',
          updated
        );
      }

      return errorResponse(
        'Tipe data UPDATE tidak valid.'
      );
    }

    /* ========================================================
       DELETE CP / TP
    ======================================================== */

    if (action === 'DELETE') {
      const numericId = toPositiveInteger(body.id);

      if (!numericId) {
        return errorResponse('ID data tidak valid.');
      }

      /* DELETE CP */
      if (type === 'CP') {
        const existingCP = await findSdCP(numericId);

        if (!existingCP) {
          return errorResponse(
            'Capaian Pembelajaran jenjang SD tidak ditemukan.',
            404
          );
        }

        const result = await prisma.$transaction(
          async tx => {
            const usedScores = await tx.assessment.count({
              where: {
                tp: {
                  cpId: numericId,
                },
              },
            });

            if (usedScores > 0) {
              return { kind: 'SCORES' as const, count: usedScores };
            }

            const usedHalaqahs = await tx.halaqah.count({
              where: {
                cps: {
                  some: {
                    id: numericId,
                  },
                },
              },
            });

            if (usedHalaqahs > 0) {
              return 'HALAQAH';
            }

            await tx.cP.delete({
              where: {
                id: numericId,
              },
            });

            return 'DELETED';
          },
          {
            isolationLevel: 'Serializable',
          }
        );

        if (typeof result === 'object' && result.kind === 'SCORES') {
          return errorResponse(
            `CP tidak dapat dihapus: masih ada ${result.count} record nilai siswa pada TP-nya, termasuk kemungkinan periode lama atau tanpa periode.`,
            409
          );
        }

        if (result === 'HALAQAH') {
          return errorResponse(
            'CP tidak dapat dihapus karena masih digunakan oleh halaqah.',
            409
          );
        }

        return successResponse(
          'Capaian Pembelajaran beserta seluruh TP berhasil dihapus.'
        );
      }

      /* DELETE TP */
      if (type === 'TP') {
        const existingTP = await prisma.tP.findFirst({
          where: {
            id: numericId,

            cp: {
              ...sdCpScope(),
            },
          },

          select: {
            id: true,
          },
        });

        if (!existingTP) {
          return errorResponse(
            'Tujuan Pembelajaran jenjang SD tidak ditemukan.',
            404
          );
        }

        const result = await prisma.$transaction(
          async tx => {
            const usedScores = await tx.assessment.count({
              where: {
                tpId: numericId,
              },
            });

            if (usedScores > 0) {
              return { kind: 'SCORES' as const, count: usedScores };
            }

            const usedHalaqahs = await tx.halaqah.count({
              where: {
                cps: {
                  some: {
                    tps: {
                      some: {
                        id: numericId,
                      },
                    },
                  },
                },
              },
            });

            if (usedHalaqahs > 0) {
              return 'HALAQAH';
            }

            await tx.tP.delete({
              where: {
                id: numericId,
              },
            });

            return 'DELETED';
          },
          {
            isolationLevel: 'Serializable',
          }
        );

        if (typeof result === 'object' && result.kind === 'SCORES') {
          return errorResponse(
            `TP tidak dapat dihapus: masih ada ${result.count} record nilai siswa dari seluruh kelas dan periode, termasuk kemungkinan nilai historis atau tanpa periode. Kosongkan nilai aktif melalui menu Penilaian; nilai historis tetap dilindungi.`,
            409
          );
        }

        if (result === 'HALAQAH') {
          return errorResponse(
            'TP tidak dapat dihapus karena CP-nya masih digunakan oleh halaqah.',
            409
          );
        }

        return successResponse(
          'Tujuan Pembelajaran berhasil dihapus.'
        );
      }

      return errorResponse(
        'Tipe data DELETE tidak valid.'
      );
    }

    /* ========================================================
       ACTION TIDAK DIKENAL
    ======================================================== */

    return errorResponse('Aksi tidak valid.');
  } catch (error: unknown) {
    console.error(
      'POST /api/curriculum ERROR:',
      error
    );

    const schemaError = databaseError(error);

    if (schemaError) {
      return schemaError;
    }

    const code = getErrorCode(error);

    if (code === 'P2034') {
      return errorResponse(
        'Data kurikulum sedang diubah oleh proses lain. Silakan ulangi.',
        409
      );
    }

    if (code === 'P2002') {
      return errorResponse(
        'Kode atau data kurikulum tersebut sudah terdaftar.',
        409
      );
    }

    if (code === 'P2003') {
      return errorResponse(
        'Mata pelajaran atau Capaian Pembelajaran yang digunakan tidak valid atau masih memiliki relasi.',
        409
      );
    }

    if (code === 'P2025') {
      return errorResponse(
        'Data kurikulum tidak ditemukan.',
        404
      );
    }

    return errorResponse(
      'Terjadi kesalahan saat memproses data kurikulum.',
      500
    );
  }
}