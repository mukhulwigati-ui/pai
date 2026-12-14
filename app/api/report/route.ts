import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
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

/* ============================================================
   DEFAULT SETTINGS
============================================================ */

const DEFAULT_SETTINGS = {
  schoolName:
    'Sekolah Dasar Islam Terpadu Khoiro Ummah',

  academicYear:
    '2026/2027',

  semester:
    'Ganjil',

  principalName:
    'Kepala Sekolah',
};

/* ============================================================
   TYPES
============================================================ */

type TpAchievement = { tpId: number; code: string; description: string; score: number };

type CategoryScore = {
  achievements: TpAchievement[];
  tpScores: number[];

  sts: number;

  sas: number;

  hasSts: boolean;

  hasSas: boolean;
};

type SubjectScore = {
  ORAL: CategoryScore;

  WRITTEN: CategoryScore;
};

type PersonalityShape = {
  suluk?: string | null;

  muwadhotah?: string | null;

  nadzofah?: string | null;

  indhiplat?: string | null;
};

type PaiTeacherNoteShape = {
  note?: string | null;
};

type AttendanceShape = {
  status?: string | null;
};

/* ============================================================
   HELPERS
============================================================ */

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

function toPositiveInteger(
  value: unknown
): number | null {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
  const numberValue = Number(value);

  if (
    !Number.isSafeInteger(numberValue) ||
    numberValue <= 0
  ) {
    return null;
  }

  return numberValue;
}

function normalizeText(
  value: unknown
): string {
  return String(
    value ?? ''
  )
    .trim()
    .replace(/\s+/g, ' ');
}

function normalizeUpper(
  value: unknown
): string {
  return normalizeText(
    value
  ).toUpperCase();
}

function isTartili(value: unknown): boolean {
  return normalizeText(value).toLowerCase() === 'tartili';
}

function displayPredicate(value: unknown): string {
  const text = normalizeText(value);
  return text.replace(/\bjeid\b/gi, 'Jayyid') || '-';
}

function normalizeScore(
  value: unknown
): number | null {
  if (value === null || value === undefined ||
      (typeof value !== 'number' && typeof value !== 'string') ||
      (typeof value === 'string' && !value.trim())) return null;
  const score = Number(value);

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

function getSemesterNumber(
  semester: unknown
): number {
  const normalized =
    normalizeText(
      semester
    ).toLowerCase();

  if (
    normalized === 'genap' ||
    normalized === '2' ||
    normalized.includes(
      'semester 2'
    )
  ) {
    return 2;
  }

  return 1;
}

/* ============================================================
   CATEGORY
============================================================ */

function createEmptyCategory():
  CategoryScore {
  return {
    tpScores: [],
    achievements: [],

    sts: 0,

    sas: 0,

    hasSts: false,

    hasSas: false,
  };
}

/* ============================================================
   HITUNG NILAI AKHIR
============================================================ */

/**
 * Rumus dipertahankan dari sistem sebelumnya:
 *
 * TP  = bobot 2
 * STS = bobot 1
 * SAS = bobot 1
 *
 * Jika STS / SAS belum ada,
 * rata-rata TP digunakan sebagai pengganti.
 *
 * CATATAN:
 * Selama Assessment belum memiliki subjectId untuk STS/SAS,
 * STS/SAS tanpa TP tidak dapat dipetakan secara aman ke mapel.
 */
function calculateFinalScore(
  data: CategoryScore
) {
  const tpScores =
    data.tpScores;

  if (
    tpScores.length === 0 &&
    !data.hasSts &&
    !data.hasSas
  ) {
    return null;
  }

  if (tpScores.length === 0) {
    const available = [data.hasSts ? data.sts : null, data.hasSas ? data.sas : null].filter((score): score is number => score !== null);
    return Math.round(available.reduce((sum, score) => sum + score, 0) / available.length);
  }

  const totalTP =
    tpScores.reduce(
      (
        total,
        score
      ) =>
        total +
        score,
      0
    );

  const averageTP =
    tpScores.length > 0
      ? totalTP /
        tpScores.length
      : 0;

  const sts =
    data.hasSts
      ? data.sts
      : averageTP;

  const sas =
    data.hasSas
      ? data.sas
      : averageTP;

  const finalScore =
    (
      2 *
        averageTP +
      sts +
      sas
    ) /
    4;

  return Math.round(
    finalScore
  );
}

/* ============================================================
   GET /api/report
============================================================ */

export async function GET(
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
       STUDENT ID
    -------------------------------------------------------- */

    const {
      searchParams,
    } =
      new URL(
        request.url
      );

    const studentId =
      toPositiveInteger(
        searchParams.get(
          'studentId'
        )
      );

    if (!studentId) {
      return errorResponse(
        'ID siswa tidak valid.'
      );
    }

    /* --------------------------------------------------------
       SETTINGS
    -------------------------------------------------------- */

    const systemSetting =
      await prisma.systemSetting.findFirst({
        orderBy: {
          id:
            'asc',
        },
      });

    // Baca field hanya jika sudah ada pada skema pengaturan saat ini.
    // Tidak menambah kolom Prisma atau memakai nama admin sebagai guru.
    const configuredPaiTeacherName = normalizeText(
      systemSetting && 'paiTeacherName' in systemSetting
        ? systemSetting.paiTeacherName
        : ''
    );
    const paiTeacherName = configuredPaiTeacherName ||
      normalizeText(process.env.PAI_TEACHER_NAME);

    const settings = {
      paiTeacherName,
      schoolName:
        systemSetting
          ?.schoolName ||
        DEFAULT_SETTINGS.schoolName,

      academicYear:
        systemSetting
          ?.academicYear ||
        DEFAULT_SETTINGS.academicYear,

      semester:
        systemSetting
          ?.semester ||
        DEFAULT_SETTINGS.semester,

      principalName:
        systemSetting
          ?.principalName ||
        DEFAULT_SETTINGS.principalName,
    };

    const activeSemester = getSemesterNumber(settings.semester);
    const yearMatch = /^(\d{4})\/(\d{4})$/.exec(settings.academicYear.trim());
    if (!yearMatch || Number(yearMatch[2]) !== Number(yearMatch[1]) + 1) {
      return errorResponse('Tahun ajaran tidak valid.', 400);
    }
    const startYear = Number(yearMatch[1]);
    const attendanceStart = new Date(Date.UTC(startYear + (activeSemester === 2 ? 1 : 0), activeSemester === 2 ? 0 : 6, 1));
    const attendanceEnd = new Date(Date.UTC(startYear + 1, activeSemester === 2 ? 6 : 0, 1));

    /* --------------------------------------------------------
       STUDENT
    -------------------------------------------------------- */

    const student =
      await prisma.student.findUnique({
        where: {
          id:
            studentId,
        },

        include: {
          assessments: {
            include: {
              subject: true,
              tp: {
                include: {
                  cp: {
                    include: {
                      subject:
                        true,
                    },
                  },
                },
              },
            },

            orderBy: {
              id:
                'asc',
            },
          },

          personality:
            true,

          homeroomNote:
            true,

          attendances: { where: { date: { gte: attendanceStart, lt: attendanceEnd } }, select: { status: true } },
        },
      });

    if (!student) {
      return errorResponse(
        'Siswa tidak ditemukan.',
        404
      );
    }

    /* ========================================================
       VALIDASI KELAS SD
    ======================================================== */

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
        'Siswa tersebut tidak terdaftar pada kelas SD yang valid.',
        400
      );
    }

    const classStatus =
      normalizeText(
        classRoom.status
      ).toLowerCase();

    if (
      classStatus ===
        'nonaktif' ||
      classStatus ===
        'tidak aktif'
    ) {
      return errorResponse(
        `Kelas ${classRoom.name} sedang tidak aktif.`,
        400
      );
    }

    // Tartili mengikuti halaqah pada periode aktif, bukan tingkat kelas.
    const halaqahMemberships = await prisma.halaqahMember.findMany({
      where: {
        studentId,
        leftAt: null,
        halaqah: {
          active: true,
          academicYear: settings.academicYear,
          semester: activeSemester,
        },
      },
      select: {
        halaqah: {
          select: {
            id: true,
            name: true,
            jilid: true,
            academicYear: true,
            semester: true,
            teacher: { select: { fullname: true } },
            cps: {
              where: {
                semester: activeSemester,
                subject: { level: SCHOOL_LEVEL, name: { equals: 'Tartili', mode: 'insensitive' } },
              },
              select: { id: true },
            },
          },
        },
      },
    });

    if (halaqahMemberships.length > 1) {
      return errorResponse(
        'Siswa memiliki lebih dari satu halaqah aktif pada periode ini. Perbaiki keanggotaan halaqah terlebih dahulu.',
        409
      );
    }

    const activeHalaqah = halaqahMemberships[0]?.halaqah ?? null;
    const tartiliCpIds = new Set(
      activeHalaqah?.cps.map((cp) => cp.id) ?? []
    );

    /* ========================================================
       1. KEHADIRAN
    ======================================================== */

    let sakit = 0;
    let izin = 0;
    let alpa = 0;

    const attendances =
      Array.isArray(
        student.attendances
      )
        ? student.attendances
        : [];

    for (
      const rawAttendance of attendances
    ) {
      const attendance =
        rawAttendance as AttendanceShape;

      const status =
        normalizeUpper(
          attendance.status
        );

      switch (status) {
        case 'SAKIT':
          sakit++;
          break;

        case 'IZIN':
          izin++;
          break;

        case 'ALPA':
          alpa++;
          break;

        default:
          break;
      }
    }

    /* ========================================================
       2. KELOMPOKKAN NILAI PER MAPEL
    ======================================================== */

    const subjectMap:
      Record<
        string,
        SubjectScore
      > = {};

    const assessments =
      Array.isArray(
        student.assessments
      )
        ? student.assessments
        : [];

    // ORAL/TP_ORAL dan WRITTEN/TP_WRITTEN mewakili TP yang sama.
    // Ambil record dengan ID terbaru jika kedua format lama/baru masih tersimpan.
    const latestAssessments = new Map<string, (typeof assessments)[number]>();
    for (const assessment of assessments) {
      if (!assessment.tp) continue;
      if (assessment.academicYear != null && assessment.academicYear !== settings.academicYear) continue;
      if (assessment.semester != null && assessment.semester !== activeSemester) continue;
      const type = normalizeUpper(assessment.type).replace(/^TP_/, '');
      const key = `${assessment.tp.id}:${type}`;
      const previous = latestAssessments.get(key);
      const exactPeriod = assessment.academicYear === settings.academicYear && assessment.semester === activeSemester;
      const previousExact = previous?.academicYear === settings.academicYear && previous?.semester === activeSemester;
      if (!previousExact || exactPeriod) latestAssessments.set(key, assessment);
    }

    for (const assessment of latestAssessments.values()) {
      /* ------------------------------------------------------
         RECORD WAJIB MEMILIKI TP
         UNTUK DAPAT DIHUBUNGKAN KE MAPEL
      ------------------------------------------------------ */

      if (
        !assessment.tp ||
        !assessment.tp.cp ||
        !assessment.tp.cp
          .subject
      ) {
        /*
         * STS/SAS dengan tpId = null saat ini
         * sengaja dilewati.
         *
         * Tanpa subjectId, backend tidak bisa
         * mengetahui ini STS/SAS mapel apa.
         */
        continue;
      }

      const cp =
        assessment.tp.cp;

      const subject =
        cp.subject;

      /* ------------------------------------------------------
         HANYA SUBJECT SD
      ------------------------------------------------------ */

      if (
        normalizeUpper(
          subject.level
        ) !==
        SCHOOL_LEVEL
      ) {
        continue;
      }

      const tartili = isTartili(subject.name);
      if (tartili) {
        // Nilai dari jilid/kelompok lain tidak ikut masuk rapor.
        if (!activeHalaqah || Number(cp.grade) !== Number(activeHalaqah.jilid) || !tartiliCpIds.has(cp.id)) continue;
      } else if (Number(cp.grade) !== Number(classRoom.grade)) {
        continue;
      }

      /* ------------------------------------------------------
         HARUS SEMESTER AKTIF
      ------------------------------------------------------ */

      const cpSemester =
        Number(
          cp.semester
        );

      if (
        !VALID_SEMESTERS.includes(
          cpSemester
        ) ||
        cpSemester !==
          activeSemester
      ) {
        continue;
      }

      /* ------------------------------------------------------
         SUBJECT NAME
      ------------------------------------------------------ */

      const subjectName =
        normalizeText(
          subject.name
        );

      if (!subjectName) {
        continue;
      }

      /* ------------------------------------------------------
         SCORE
      ------------------------------------------------------ */

      const score =
        normalizeScore(
          assessment.score
        );

      if (
        score === null
      ) {
        continue;
      }

      /* ------------------------------------------------------
         TYPE
      ------------------------------------------------------ */

      const type =
        normalizeUpper(
          assessment.type
        );

      // Tartili hanya memakai nilai TP, sesuai halaman input halaqah.
      if (tartili && !['ORAL', 'TP_ORAL', 'WRITTEN', 'TP_WRITTEN'].includes(type)) {
        continue;
      }
      if (!['ORAL', 'TP_ORAL', 'WRITTEN', 'TP_WRITTEN',
        'STS_ORAL', 'STS_WRITTEN', 'SAS_ORAL', 'SAS_WRITTEN'].includes(type)) {
        continue;
      }

      if (
        !subjectMap[
          subjectName
        ]
      ) {
        subjectMap[
          subjectName
        ] = {
          ORAL:
            createEmptyCategory(),

          WRITTEN:
            createEmptyCategory(),
        };
      }

      const subjectScore =
        subjectMap[
          subjectName
        ];

      /* ------------------------------------------------------
         TP LISAN
      ------------------------------------------------------ */

      if (
        type ===
          'ORAL' ||
        type ===
          'TP_ORAL'
      ) {
        subjectScore.ORAL
          .tpScores.push(
            score
          );
        subjectScore.ORAL.achievements.push({
          tpId: assessment.tp.id,
          code: assessment.tp.code,
          description: assessment.tp.description,
          score,
        });

        continue;
      }

      /* ------------------------------------------------------
         TP TERTULIS
      ------------------------------------------------------ */

      if (
        type ===
          'WRITTEN' ||
        type ===
          'TP_WRITTEN'
      ) {
        subjectScore.WRITTEN
          .tpScores.push(
            score
          );
        subjectScore.WRITTEN.achievements.push({
          tpId: assessment.tp.id,
          code: assessment.tp.code,
          description: assessment.tp.description,
          score,
        });

        continue;
      }

      /*
       * Bila suatu saat STS/SAS disimpan
       * dengan TP atau subject relation yang jelas,
       * logic ini tetap mendukungnya.
       */

      if (
        type ===
        'STS_ORAL'
      ) {
        subjectScore.ORAL
          .sts =
          score;

        subjectScore.ORAL
          .hasSts =
          true;

        continue;
      }

      if (
        type ===
        'STS_WRITTEN'
      ) {
        subjectScore.WRITTEN
          .sts =
          score;

        subjectScore.WRITTEN
          .hasSts =
          true;

        continue;
      }

      if (
        type ===
        'SAS_ORAL'
      ) {
        subjectScore.ORAL
          .sas =
          score;

        subjectScore.ORAL
          .hasSas =
          true;

        continue;
      }

      if (
        type ===
        'SAS_WRITTEN'
      ) {
        subjectScore.WRITTEN
          .sas =
          score;

        subjectScore.WRITTEN
          .hasSas =
          true;
      }
    }

    // STS/SAS baru memiliki mapel dan periode sendiri, tanpa TP.
    for (const assessment of assessments) {
      const subject = assessment.subject;
      if (assessment.tpId !== null || !subject ||
          assessment.academicYear !== settings.academicYear ||
          assessment.semester !== activeSemester ||
          normalizeUpper(subject.level) !== SCHOOL_LEVEL ||
          isTartili(subject.name)) continue;

      const type = normalizeUpper(assessment.type);
      if (!['STS_ORAL', 'STS_WRITTEN', 'SAS_ORAL', 'SAS_WRITTEN'].includes(type)) continue;
      const score = normalizeScore(assessment.score);
      const subjectName = normalizeText(subject.name);
      if (score === null || !subjectName) continue;

      const categories = subjectMap[subjectName] ??= {
        ORAL: createEmptyCategory(),
        WRITTEN: createEmptyCategory(),
      };
      const category = type.endsWith('_ORAL') ? categories.ORAL : categories.WRITTEN;
      if (type.startsWith('STS_')) {
        category.sts = score;
        category.hasSts = true;
      } else {
        category.sas = score;
        category.hasSas = true;
      }
    }

    /* ========================================================
       3. NILAI RAPOR
    ======================================================== */

    const scoreRecords:
      Array<{
        id: number;

        subjectName:
          string;

        type:
          | 'ORAL'
          | 'WRITTEN';

        score:
          number;

        tpCode:
          null;

        tpDescription:
          null;
        tpAchievements: TpAchievement[];
        examResults: { sts: number | null; sas: number | null };
        curriculumObjectives: string[];
      }> = [];

    let scoreRecordId =
      1;

    // Curriculum context is not evidence of individual TP mastery.
    const curriculum = await prisma.tP.findMany({
      where: { cp: { semester: activeSemester, grade: classRoom.grade, subject: { level: SCHOOL_LEVEL, NOT: { name: { equals: 'Tartili', mode: 'insensitive' } } } } },
      select: { description: true, cp: { select: { subject: { select: { name: true } } } } },
      orderBy: { id: 'asc' },
    });
    const objectivesFor = (name: string) => [...new Set(curriculum.filter(tp => normalizeText(tp.cp.subject.name).toLowerCase() === name.toLowerCase()).map(tp => tp.description.trim()).filter(Boolean))];
    const sortedSubjects =
      Object.entries(
        subjectMap
      ).sort(
        (
          [subjectA],
          [subjectB]
        ) =>
          subjectA.localeCompare(
            subjectB,
            'id'
          )
      );

    for (
      const [
        subjectName,
        categories,
      ] of sortedSubjects
    ) {
      const oralScore =
        calculateFinalScore(
          categories.ORAL
        );

      const writtenScore =
        calculateFinalScore(
          categories.WRITTEN
        );

      if (
        oralScore !==
        null
      ) {
        scoreRecords.push({
          id:
            scoreRecordId++,

          subjectName,

          type:
            'ORAL',

          score:
            oralScore,

          curriculumObjectives: objectivesFor(subjectName),
          tpCode:
            null,

          tpDescription:
            null,
          tpAchievements: categories.ORAL.achievements,
          examResults: { sts: categories.ORAL.hasSts ? categories.ORAL.sts : null, sas: categories.ORAL.hasSas ? categories.ORAL.sas : null },
        });
      }

      if (
        writtenScore !==
        null
      ) {
        scoreRecords.push({
          id:
            scoreRecordId++,

          subjectName,

          type:
            'WRITTEN',

          score:
            writtenScore,

          curriculumObjectives: objectivesFor(subjectName),
          tpCode:
            null,

          tpDescription:
            null,
          tpAchievements: categories.WRITTEN.achievements,
          examResults: { sts: categories.WRITTEN.hasSts ? categories.WRITTEN.sts : null, sas: categories.WRITTEN.hasSas ? categories.WRITTEN.sas : null },
        });
      }
    }

    /* ========================================================
       4. RATA-RATA
    ======================================================== */

    const totalScore =
      scoreRecords.reduce(
        (
          total,
          record
        ) =>
          total +
          record.score,
        0
      );

    const averageScore =
      scoreRecords.length >
      0
        ? Number(
            (
              totalScore /
              scoreRecords.length
            ).toFixed(
              1
            )
          )
        : 0;

    /* ========================================================
       6. KEPRIBADIAN
    ======================================================== */

    const rawPersonality =
      student.personality as
        | PersonalityShape
        | null;

    const personality =
      rawPersonality
        ? [
            {
              name:
                'Perilaku & Akhlak',

              value: displayPredicate(rawPersonality.suluk),
            },

            {
              name:
                'Konsistensi & Ketekunan',

              value: displayPredicate(rawPersonality.muwadhotah),
            },

            {
              name:
                'Kebersihan & Kerapian',

              value: displayPredicate(rawPersonality.nadzofah),
            },

            {
              name:
                'Disiplin & Tanggung Jawab',

              value: displayPredicate(rawPersonality.indhiplat),
            },
          ]
        : [];

    /* ========================================================
       7. CATATAN GURU PAI
    ======================================================== */

    const rawPaiTeacherNote =
      student.homeroomNote as
        | PaiTeacherNoteShape
        | null;

    // Model lama tetap dipakai agar catatan tersimpan tidak hilang.
    // Pertahankan baris baru dalam catatan guru PAI.
    const paiTeacherNote = String(rawPaiTeacherNote?.note ?? '').trim();

    /* ========================================================
       8. DATA SISWA AMAN
       Jangan kirim relation mentah yang tidak perlu
    ======================================================== */

    const studentData = {
      id:
        student.id,

      nisn:
        student.nisn,

      fullname:
        student.fullname,

      gender:
        student.gender,

      class_name:
        student.class_name,
    };

    /* ========================================================
       9. REPORT FINAL
    ======================================================== */

    const reportData = {
      ...studentData,

      schoolName:
        settings.schoolName,

      academicYear:
        settings.academicYear,

      semester:
        settings.semester,

      principalName:
        settings.principalName,

      paiTeacherName: settings.paiTeacherName,

      settings,

      class: {
        id:
          classRoom.id,

        name:
          classRoom.name,

        level:
          classRoom.level,

        grade:
          classRoom.grade,
      },

      halaqah: activeHalaqah ? {
        id: activeHalaqah.id,
        name: activeHalaqah.name,
        jilid: activeHalaqah.jilid,
        academicYear: activeHalaqah.academicYear,
        semester: activeHalaqah.semester,
        teacherName: activeHalaqah.teacher?.fullname ?? '',
      } : null,

      scoreRecords,

      personality,

      paiTeacherNote,

      // Alias untuk halaman lama yang belum diperbarui.
      homeroomNote: paiTeacherNote,

      attendance: {
        sakit,

        izin,

        alpa,
      },

      averageScore,


      /*
       * Belum dihitung otomatis.
       * Lebih aman null daripada
       * memberi ranking yang salah.
       */
      rank:
        null,
    };

    /* ========================================================
       RESPONSE
    ======================================================== */

    return NextResponse.json(
      {
        success: true,

        message:
          'Data rapor PAI berhasil dimuat.',

        /*
         * Untuk frontend rapor yang sudah ada.
         */
        report:
          reportData,

        /*
         * Format response baru/konsisten.
         */
        data:
          reportData,
      },
      {
        status: 200,

        headers: {
          'Cache-Control':
            'no-store, no-cache, must-revalidate, proxy-revalidate',

          Pragma:
            'no-cache',

          Expires:
            '0',
        },
      }
    );
  } catch (
    error: unknown
  ) {
    console.error(
      'GET /api/report ERROR:',
      error
    );

    const prismaError =
      error as {
        code?: string;
      };

    if (prismaError?.code === 'P2021') {
      return errorResponse(
        'Tabel yang diperlukan untuk rapor belum tersedia. Periksa log server; jika tabel halaqah belum ada, jalankan SQL penambahan halaqah pada database aplikasi.',
        503
      );
    }

    if (prismaError?.code === 'P2022') {
      return errorResponse(
        'Kolom database belum sesuai dengan schema Prisma. Periksa log server dan terapkan perubahan schema yang diperlukan.',
        503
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
            'Data siswa atau rapor tidak ditemukan.',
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
            'Terdapat relasi data rapor yang tidak valid.',
        },
        {
          status: 400,
        }
      );
    }

    return NextResponse.json(
      {
        success: false,

        message:
          'Gagal memuat data rapor dari server.',
      },
      {
        status: 500,
      }
    );
  }
}