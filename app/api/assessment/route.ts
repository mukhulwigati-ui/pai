import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/* ============================================================
   KONFIGURASI
============================================================ */

const SCHOOL_LEVEL = 'SD';

const VALID_GRADES = [
  1,
  2,
  3,
  4,
  5,
  6,
];

const VALID_SEMESTERS = [
  1,
  2,
];

const VALID_ASSESSMENT_TYPES = [
  'ORAL',
  'WRITTEN',
  'STS_ORAL',
  'STS_WRITTEN',
  'SAS_ORAL',
  'SAS_WRITTEN',
] as const;

type AssessmentType =
  (typeof VALID_ASSESSMENT_TYPES)[number];

/* ============================================================
   HELPERS
============================================================ */

function normalizeText(
  value: unknown
): string {
  return String(
    value ?? ''
  )
    .trim()
    .replace(/\s+/g, ' ');
}

function normalizeType(
  value: unknown
): string {
  return normalizeText(
    value
  ).toUpperCase();
}

function toPositiveInteger(
  value: unknown
): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^\d+$/.test(value.trim())) return null;
  const numberValue = Number(value);

  if (
    !Number.isSafeInteger(numberValue) ||
    numberValue <= 0
  ) {
    return null;
  }

  return numberValue;
}

function toScore(
  value: unknown
): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const score = Number(value);
  if (!Number.isInteger(score)) return null;

  if (
    !Number.isFinite(
      score
    )
  ) {
    return null;
  }

  if (
    score < 0 ||
    score > 100
  ) {
    return null;
  }

  return score;
}

function isValidAssessmentType(
  value: string
): value is AssessmentType {
  return VALID_ASSESSMENT_TYPES.includes(
    value as AssessmentType
  );
}

function isTpBasedAssessment(
  type: AssessmentType
) {
  return (
    type === 'ORAL' ||
    type === 'WRITTEN'
  );
}

function errorResponse(
  message: string,
  status = 400
) {
  return NextResponse.json(
    {
      success: false,
      message,
    },
    {
      status,
    }
  );
}

/* ============================================================
   GET /api/assessment
   AMBIL SELURUH ASESMEN KHUSUS SD
   HANYA ADMIN
============================================================ */

export async function GET() {
  try {
    /* --------------------------------------------------------
       AUTH
    -------------------------------------------------------- */

    const auth =
      await requireAdmin();

    if (!auth.authorized) {
      return NextResponse.json(
        {
          success: false,
          message:
            auth.message,
        },
        {
          status:
            auth.status,
        }
      );
    }

    /* --------------------------------------------------------
       AMBIL DAFTAR KELAS SD
    -------------------------------------------------------- */

    const sdClasses =
      await prisma.classRoom.findMany({
        where: {
          level:
            SCHOOL_LEVEL,

          grade: {
            in:
              VALID_GRADES,
          },
        },

        select: {
          name: true,
        },
      });

    const validClassNames =
      sdClasses.map(
        (
          item
        ) =>
          item.name
      );

    /* --------------------------------------------------------
       QUERY
    -------------------------------------------------------- */

    const period = await prisma.systemSetting.findFirst({ orderBy: { id: 'asc' } });
    const label = String(period?.semester ?? '').trim().toLowerCase();
    const periodSemester = ['ganjil', '1', 'semester 1'].includes(label) ? 1 : ['genap', '2', 'semester 2'].includes(label) ? 2 : null;
    if (!period?.academicYear || !periodSemester) return errorResponse('Periode akademik belum diatur.', 400);
    const assessments =
      await prisma.assessment.findMany({
        where: {
          academicYear: period.academicYear,
          semester: periodSemester,
          student: {
            class_name: {
              in:
                validClassNames,
            },
          },

          OR: [
            /* ------------------------------------------------
               ASESMEN BERBASIS TP
            ------------------------------------------------ */

            {
              tpId: {
                not:
                  null,
              },

              tp: {
                cp: {
                  OR: [
                    { grade: { in: VALID_GRADES } },
                    { grade: { in: [7, 8] }, subject: { name: { equals: 'Tartili', mode: 'insensitive' } } },
                  ],

                  semester: {
                    in:
                      VALID_SEMESTERS,
                  },

                  subject: {
                    level:
                      SCHOOL_LEVEL,
                  },
                },
              },
            },

            /* ------------------------------------------------
               STS / SAS TANPA TP
            ------------------------------------------------ */

            {
              tpId:
                null,

              subjectId: { not: null },

              type: {
                in: [
                  'STS_ORAL',
                  'STS_WRITTEN',
                  'SAS_ORAL',
                  'SAS_WRITTEN',
                ],
              },
            },
          ],
        },

        include: {
          student: {
            select: {
              id: true,
              nisn: true,
              fullname: true,
              class_name: true,
              gender: true,
            },
          },

          tp: {
            include: {
              cp: {
                include: {
                  subject: {
                    select: {
                      id: true,
                      name: true,
                      level: true,
                    },
                  },
                },
              },
            },
          },
        },

        orderBy: {
          id:
            'desc',
        },
      });

    return NextResponse.json(
      {
        success: true,

        total:
          assessments.length,

        data:
          assessments,
      },
      {
        status: 200,
      }
    );
  } catch (
    error: unknown
  ) {
    console.error(
      'GET /api/assessment ERROR:',
      error
    );

    return NextResponse.json(
      {
        success: false,

        message:
          'Gagal memuat data asesmen siswa.',
      },
      {
        status: 500,
      }
    );
  }
}

/* ============================================================
   POST /api/assessment

   SIMPAN / UPDATE NILAI ASESMEN

   TYPE:
   - ORAL
   - WRITTEN
   - STS_ORAL
   - STS_WRITTEN
   - SAS_ORAL
   - SAS_WRITTEN

   HANYA ADMIN
============================================================ */

export async function POST(
  request: Request
) {
  try {
    /* --------------------------------------------------------
       AUTH
    -------------------------------------------------------- */

    const auth =
      await requireAdmin();

    if (!auth.authorized) {
      return NextResponse.json(
        {
          success: false,
          message:
            auth.message,
        },
        {
          status:
            auth.status,
        }
      );
    }

    /* --------------------------------------------------------
       BODY
    -------------------------------------------------------- */

    const body =
      await request.json();

    const studentId =
      toPositiveInteger(
        body?.studentId
      );

    const rawTpId =
      body?.tpId;

    const tpId =
      rawTpId ===
        null ||
      rawTpId ===
        undefined ||
      rawTpId ===
        ''
        ? null
        : toPositiveInteger(
            rawTpId
          );

    const score =
      toScore(
        body?.score
      );

    const type =
      normalizeType(
        body?.type
      );

    const specialAssessment = type.startsWith('STS_') || type.startsWith('SAS_');
    const subjectId = specialAssessment ? toPositiveInteger(body?.subjectId) : null;
    let academicYear = specialAssessment ? normalizeText(body?.academicYear) : null;
    let semester = specialAssessment ? toPositiveInteger(body?.semester) : null;

    /* --------------------------------------------------------
       VALIDASI DASAR
    -------------------------------------------------------- */

    if (!studentId) {
      return errorResponse(
        'Data siswa tidak valid.'
      );
    }

    if (score === null) {
      return errorResponse(
        'Nilai wajib berupa angka antara 0 sampai 100.'
      );
    }

    if (
      !type ||
      !isValidAssessmentType(
        type
      )
    ) {
      return errorResponse(
        'Jenis asesmen tidak valid.'
      );
    }

    if (specialAssessment && (!subjectId || !academicYear || !semester || !VALID_SEMESTERS.includes(semester))) {
      return errorResponse('Mata pelajaran, tahun ajaran, dan semester wajib dipilih untuk STS/SAS.');
    }

    /* --------------------------------------------------------
       TP WAJIB UNTUK ORAL / WRITTEN
    -------------------------------------------------------- */

    if (
      isTpBasedAssessment(
        type
      ) &&
      !tpId
    ) {
      return errorResponse(
        'Tujuan Pembelajaran wajib dipilih untuk asesmen TP.'
      );
    }

    /* --------------------------------------------------------
       TP TIDAK DIPAKAI UNTUK STS / SAS
    -------------------------------------------------------- */

    const finalTpId =
      isTpBasedAssessment(
        type
      )
        ? tpId
        : null;

    /* --------------------------------------------------------
       CEK SISWA
    -------------------------------------------------------- */

    const student =
      await prisma.student.findUnique({
        where: {
          id:
            studentId,
        },

        select: {
          id: true,
          nisn: true,
          fullname: true,
          class_name: true,
        },
      });

    if (!student) {
      return errorResponse(
        'Data siswa tidak ditemukan.',
        404
      );
    }

    /* --------------------------------------------------------
       CEK KELAS SISWA HARUS SD
    -------------------------------------------------------- */

    const classRoom =
      await prisma.classRoom.findFirst({
        where: {
          name:
            student.class_name,

          level:
            SCHOOL_LEVEL,

          grade: {
            in:
              VALID_GRADES,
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
      return errorResponse(
        `Siswa ${student.fullname} tidak terdaftar pada kelas SD yang valid.`,
        400
      );
    }

    /* --------------------------------------------------------
       CEK KELAS AKTIF
    -------------------------------------------------------- */

    const classStatus =
      String(
        classRoom.status ??
          ''
      )
        .trim()
        .toLowerCase();

    if (
      classStatus ===
        'tidak aktif' ||
      classStatus ===
        'nonaktif'
    ) {
      return errorResponse(
        `Kelas ${classRoom.name} sedang berstatus tidak aktif.`
      );
    }

    /* --------------------------------------------------------
       CEK TP
    -------------------------------------------------------- */

    if (body?.halaqahId && !finalTpId) return errorResponse('Tartili harus dinilai melalui CP/TP.', 400);

    if (finalTpId) {
      const tp = await prisma.tP.findUnique({ where: { id: finalTpId }, include: { cp: { include: { subject: true } } } });
      if (!tp || tp.cp.subject.level !== SCHOOL_LEVEL || !VALID_SEMESTERS.includes(tp.cp.semester)) {
        return errorResponse('Tujuan Pembelajaran tidak valid.', 400);
      }
      const activeSettings = await prisma.systemSetting.findFirst({ orderBy: { id: 'asc' } });
      const semesterLabel = String(activeSettings?.semester ?? '').trim().toLowerCase();
      const configuredSemester = ['ganjil', '1', 'semester 1'].includes(semesterLabel) ? 1 : ['genap', '2', 'semester 2'].includes(semesterLabel) ? 2 : null;
      if (!configuredSemester || tp.cp.semester !== configuredSemester) {
        return errorResponse('TP tidak sesuai semester aktif pada Pengaturan sekolah.', 400);
      }
      if (!specialAssessment) {
        academicYear = normalizeText(activeSettings?.academicYear);
        semester = configuredSemester;
        if (normalizeText(body?.academicYear) !== academicYear || toPositiveInteger(body?.semester) !== semester) return errorResponse('Periode formulir sudah berubah. Muat ulang halaman.', 409);
        if (!academicYear || !/^\d{4}\/\d{4}$/.test(academicYear)) return errorResponse('Tahun ajaran aktif tidak valid.', 400);
      }
      if (tp.cp.subject.name.trim().toLowerCase() === "tahfidz al qur'an") {
        if (!['ORAL', 'TP_ORAL', 'WRITTEN', 'TP_WRITTEN'].includes(type)) return errorResponse('Nilai Tahfidz harus menggunakan TP surah.', 400);
        const settings = await prisma.systemSetting.findFirst({ orderBy: { id: 'asc' } });
        const label = String(settings?.semester ?? '').trim().toLowerCase();
        const activeSemester = ['ganjil', '1', 'semester 1'].includes(label) ? 1 : ['genap', '2', 'semester 2'].includes(label) ? 2 : null;
        if (tp.cp.semester !== activeSemester) return errorResponse('Surah ini bukan target semester aktif.', 400);
      }
      if (tp.cp.subject.name.trim().toLowerCase() === 'tartili') {
        const halaqahId = toPositiveInteger(body?.halaqahId);
        const settings = await prisma.systemSetting.findFirst({ orderBy: { id: 'asc' } });
        const semester = configuredSemester;
        const group = halaqahId ? await prisma.halaqah.findFirst({
          where: { id: halaqahId, active: true, jilid: tp.cp.grade, academicYear: settings?.academicYear || '', semester,
            members: { some: { studentId, leftAt: null } }, cps: { some: { id: tp.cpId } } },
        }) : null;
        if (!group || tp.cp.semester !== semester) return errorResponse('Pilih halaqah aktif dengan anggota dan CP Tartili yang sesuai periode aktif.', 400);
      } else if (tp.cp.grade !== classRoom.grade) {
        return errorResponse('TP tidak sesuai kelas sekolah anak.', 400);
      }
    }

    if (specialAssessment) {
      const subject = await prisma.subject.findFirst({ where: { id: subjectId!, level: SCHOOL_LEVEL }, select: { id: true } });
      if (!subject) return errorResponse('Mata pelajaran untuk STS/SAS tidak valid.');
      const settings = await prisma.systemSetting.findFirst({ orderBy: { id: 'asc' } });
      const activeYear = normalizeText(settings?.academicYear);
      const label = String(settings?.semester ?? '').trim().toLowerCase();
        const activeSemester = ['ganjil', '1', 'semester 1'].includes(label) ? 1 : ['genap', '2', 'semester 2'].includes(label) ? 2 : null;
      if (!activeYear || !activeSemester || academicYear !== activeYear || semester !== activeSemester) {
        return errorResponse('Periode STS/SAS tidak sesuai pengaturan akademik aktif.');
      }
    }

    /* --------------------------------------------------------
       CARI NILAI LAMA
    -------------------------------------------------------- */

    const existingAssessment =
      await prisma.assessment.findFirst({
        where: {
          studentId,

          tpId:
            finalTpId,

          type: specialAssessment ? type : { in: [type, `TP_${type}`] },
          academicYear, semester, ...(specialAssessment ? { subjectId } : {}),
        },

        select: {
          id: true,
        },
        orderBy: { id: 'desc' },
      });

    let assessment;

    /* ========================================================
       UPDATE
    ======================================================== */

    if (
      existingAssessment
    ) {
      assessment =
        await prisma.assessment.update({
          where: {
            id:
              existingAssessment.id,
          },

          data: {
            score,
            academicYear, semester, ...(specialAssessment ? { subjectId } : {}),

            /*
             * Pastikan tpId juga konsisten.
             */
            tpId:
              finalTpId,
          },

          include: {
            student: {
              select: {
                id: true,
                nisn: true,
                fullname: true,
                class_name: true,
                gender: true,
              },
            },

            tp: {
              include: {
                cp: {
                  include: {
                    subject: {
                      select: {
                        id: true,
                        name: true,
                        level: true,
                      },
                    },
                  },
                },
              },
            },
          },
        });
    }

    /* ========================================================
       CREATE
    ======================================================== */

    else {
      assessment =
        await prisma.assessment.create({
          data: {
            studentId,

            tpId:
              finalTpId,

            score,

            type,
            academicYear, semester, ...(specialAssessment ? { subjectId } : {}),
          },

          include: {
            student: {
              select: {
                id: true,
                nisn: true,
                fullname: true,
                class_name: true,
                gender: true,
              },
            },

            tp: {
              include: {
                cp: {
                  include: {
                    subject: {
                      select: {
                        id: true,
                        name: true,
                        level: true,
                      },
                    },
                  },
                },
              },
            },
          },
        });
    }

    /* --------------------------------------------------------
       RESPONSE
    -------------------------------------------------------- */

    return NextResponse.json(
      {
        success: true,

        message:
          existingAssessment
            ? 'Nilai asesmen siswa berhasil diperbarui.'
            : 'Nilai asesmen siswa berhasil disimpan.',

        data:
          assessment,

        /*
         * Dipertahankan untuk kompatibilitas
         * dengan frontend lama.
         */
        assessment,
      },
      {
        status:
          existingAssessment
            ? 200
            : 201,
      }
    );
  } catch (
    error: unknown
  ) {
    console.error(
      'POST /api/assessment ERROR:',
      error
    );

    const prismaError =
      error as {
        code?: string;
      };

    /* --------------------------------------------------------
       UNIQUE
    -------------------------------------------------------- */

    if (
      prismaError?.code ===
      'P2002'
    ) {
      return NextResponse.json(
        {
          success: false,

          message:
            'Nilai asesmen siswa tersebut sudah tercatat.',
        },
        {
          status: 409,
        }
      );
    }

    /* --------------------------------------------------------
       FOREIGN KEY
    -------------------------------------------------------- */

    if (
      prismaError?.code ===
      'P2003'
    ) {
      return NextResponse.json(
        {
          success: false,

          message:
            'Relasi siswa atau Tujuan Pembelajaran tidak valid.',
        },
        {
          status: 400,
        }
      );
    }

    /* --------------------------------------------------------
       RECORD NOT FOUND
    -------------------------------------------------------- */

    if (
      prismaError?.code ===
      'P2025'
    ) {
      return NextResponse.json(
        {
          success: false,

          message:
            'Data asesmen siswa tidak ditemukan.',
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
          'Gagal menyimpan nilai asesmen siswa.',
      },
      {
        status: 500,
      }
    );
  }
}

/* ============================================================
   DELETE /api/assessment

   HAPUS NILAI ASESMEN
   HANYA ADMIN
============================================================ */

export async function DELETE(
  request: Request
) {
  try {
    /* --------------------------------------------------------
       AUTH
    -------------------------------------------------------- */

    const auth =
      await requireAdmin();

    if (!auth.authorized) {
      return NextResponse.json(
        {
          success: false,
          message:
            auth.message,
        },
        {
          status:
            auth.status,
        }
      );
    }

    /* --------------------------------------------------------
       BODY
    -------------------------------------------------------- */

    let body;
    try {
      body = await request.json();
    } catch {
      return errorResponse('JSON permintaan tidak valid.', 400);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return errorResponse('Data penghapusan tidak valid.', 400);
    }

    const id =
      toPositiveInteger(
        body?.id
      );

    if (!id) {
      return errorResponse(
        'ID asesmen wajib disertakan.'
      );
    }

    /* --------------------------------------------------------
       CARI ASESMEN
    -------------------------------------------------------- */

    const assessment =
      await prisma.assessment.findUnique({
        where: {
          id,
        },

        include: {
          student: {
            select: {
              id: true,
              fullname: true,
              class_name: true,
            },
          },

          tp: {
            include: {
              cp: {
                include: {
                  subject: {
                    select: {
                      id: true,
                      name: true,
                      level: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

    if (!assessment) {
      return errorResponse(
        'Data asesmen tidak ditemukan.',
        404
      );
    }

    /* --------------------------------------------------------
       VALIDASI SISWA HARUS SD
    -------------------------------------------------------- */

    const studentClass =
      await prisma.classRoom.findFirst({
        where: {
          name:
            assessment.student
              .class_name,

          level:
            SCHOOL_LEVEL,

          grade: {
            in:
              VALID_GRADES,
          },
        },

        select: {
          id: true,
        },
      });

    if (!studentClass) {
      return errorResponse(
        'Data asesmen tersebut bukan bagian dari jenjang SD.',
        403
      );
    }

    /* --------------------------------------------------------
       JIKA ADA TP, PASTIKAN TP JUGA SD
    -------------------------------------------------------- */

    if (
      assessment.tp &&
      (
        assessment.tp.cp
          ?.subject?.level !==
          SCHOOL_LEVEL ||
        (!VALID_GRADES.includes(Number(assessment.tp.cp?.grade)) &&
          !([7, 8].includes(Number(assessment.tp.cp?.grade)) && assessment.tp.cp?.subject?.name.trim().toLowerCase() === 'tartili'))
      )
    ) {
      return errorResponse(
        'Data asesmen tersebut bukan bagian dari kurikulum SD.',
        403
      );
    }

    /* --------------------------------------------------------
       DELETE
    -------------------------------------------------------- */

    const settings = await prisma.systemSetting.findFirst({ orderBy: { id: 'asc' } });
    const academicYear = String(settings?.academicYear ?? '').trim();
    const label = String(settings?.semester ?? '').trim().toLowerCase();
    const semester = ['ganjil', '1', 'semester 1'].includes(label) ? 1 : ['genap', '2', 'semester 2'].includes(label) ? 2 : null;
    if (!academicYear || semester === null || assessment.academicYear !== academicYear || assessment.semester !== semester) {
      return errorResponse('Nilai historis atau tanpa periode tidak dapat dihapus melalui periode aktif.', 409);
    }
    if (typeof body.expectedScore !== 'number' || !Number.isInteger(body.expectedScore) || body.expectedScore < 0 || body.expectedScore > 100) {
      return errorResponse('Nilai pembanding wajib berupa angka 0–100.', 400);
    }
    if (normalizeText(body?.academicYear) !== academicYear || toPositiveInteger(body?.semester) !== semester || toScore(body?.expectedScore) !== assessment.score) return errorResponse('Nilai atau periode sudah berubah. Muat ulang halaman.', 409);
    const deleted = await prisma.assessment.deleteMany({ where: { id, academicYear, semester, score: assessment.score } });
    if (!deleted.count) return errorResponse('Nilai sudah berubah atau tidak tersedia.', 409);

    return NextResponse.json(
      {
        success: true,

        message:
          'Nilai asesmen siswa berhasil dihapus.',
      },
      {
        status: 200,
      }
    );
  } catch (
    error: unknown
  ) {
    console.error(
      'DELETE /api/assessment ERROR:',
      error
    );

    const prismaError =
      error as {
        code?: string;
      };

    if (
      prismaError?.code ===
      'P2025'
    ) {
      return NextResponse.json(
        {
          success: false,

          message:
            'Data asesmen tidak ditemukan.',
        },
        {
          status: 404,
        }
      );
    }

    if (
      prismaError?.code ===
      'P2003'
    ) {
      return NextResponse.json(
        {
          success: false,

          message:
            'Nilai asesmen tidak dapat dihapus karena masih digunakan oleh data lain.',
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
          'Gagal menghapus nilai asesmen siswa.',
      },
      {
        status: 500,
      }
    );
  }
}