
'use client';

import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ComponentType,
} from 'react';

import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  GraduationCap,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  X,
  Trash2,
  Layers,
} from 'lucide-react';

/* ============================================================
   TYPES
============================================================ */

type Teacher = {
  id: number;
  fullname: string;
  identity_number?: string | null;
  status?: string | null;
  role?: string | null;
};

type Subject = {
  id: number;
  name: string;
  level?: string | null;
};

type ClassRoom = {
  id: number;
  name: string;
  level?: string | null;
  grade?: number | null;
  status?: string | null;
};

type Assignment = {
  id: number;
  teacherId?: number;
  subjectId?: number;
  className?: string | null;
  jilid?: number | null;
  academicYear?: string | null;

  teacher?: {
    id?: number;
    fullname?: string | null;
  } | null;

  subject?: {
    id?: number;
    name?: string | null;
  } | null;
};

/* ============================================================
   CONFIG
============================================================ */

const SCHOOL_LEVEL = 'SD';

const MIN_GRADE = 1;
const MAX_GRADE = 6;

const MIN_JILID = 1;
const MAX_JILID = 8;

/* ============================================================
   HELPERS
============================================================ */

function normalizeArray<T>(
  data: unknown,
  possibleKeys: string[] = []
): T[] {
  if (Array.isArray(data)) {
    return data as T[];
  }

  if (
    data &&
    typeof data === 'object'
  ) {
    const objectData =
      data as Record<string, unknown>;

    for (const key of possibleKeys) {
      if (Array.isArray(objectData[key])) {
        return objectData[key] as T[];
      }
    }

    if (Array.isArray(objectData.data)) {
      return objectData.data as T[];
    }
  }

  return [];
}

async function getApiError(
  response: Response,
  fallback: string
): Promise<string> {
  try {
    const data = await response.json();

    return (
      data?.message ||
      data?.error ||
      fallback
    );
  } catch {
    return fallback;
  }
}

function isTartiliSubject(
  subjectName?: string | null
): boolean {
  return String(subjectName ?? '')
    .trim()
    .toLowerCase()
    .includes('tartili');
}

function getJilidLabel(jilid: number): string {
  if (jilid === 7) {
    return 'Materi Gharib';
  }

  if (jilid === 8) {
    return 'Materi Tahsin';
  }

  return `Jilid ${jilid}`;
}

function isInactive(status?: string | null): boolean {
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

/* ============================================================
   PAGE
============================================================ */

export default function AssignmentsPage() {
  /* ==========================================================
     DATA STATE
  ========================================================== */

  const [assignments, setAssignments] =
    useState<Assignment[]>([]);

  const [teachers, setTeachers] =
    useState<Teacher[]>([]);

  const [subjects, setSubjects] =
    useState<Subject[]>([]);

  const [classes, setClasses] =
    useState<ClassRoom[]>([]);

  /* ==========================================================
     FORM STATE
  ========================================================== */

  const [teacherId, setTeacherId] =
    useState('');

  const [subjectId, setSubjectId] =
    useState('');

  const [className, setClassName] =
    useState('');

  const [jilid, setJilid] =
    useState('');

  /* ==========================================================
     UI STATE
  ========================================================== */

  const [message, setMessage] =
    useState('');

  const [messageType, setMessageType] =
    useState<'success' | 'error'>('success');

  const [loading, setLoading] =
    useState(true);

  const [submitting, setSubmitting] =
    useState(false);

  const [deletingId, setDeletingId] =
    useState<number | null>(null);

  const [search, setSearch] =
    useState('');

  /* ==========================================================
     SELECTED SUBJECT
  ========================================================== */

  const selectedSubject = useMemo(() => {
    return subjects.find(
      (subject) =>
        String(subject.id) === subjectId
    );
  }, [subjects, subjectId]);

  const isTartili = useMemo(() => {
    return isTartiliSubject(
      selectedSubject?.name
    );
  }, [selectedSubject]);

  /* ==========================================================
     FETCH ALL DATA
  ========================================================== */

  const fetchData = async () => {
    try {
      setLoading(true);
      setMessage('');

      const [
        resAssig,
        resTeach,
        resSubj,
        resClass,
      ] = await Promise.all([
        fetch('/api/assignments', {
          cache: 'no-store',
        }),

        fetch('/api/teachers', {
          cache: 'no-store',
        }),

        fetch(
          `/api/subjects?level=${SCHOOL_LEVEL}`,
          {
            cache: 'no-store',
          }
        ),

        fetch('/api/classes', {
          cache: 'no-store',
        }),
      ]);

      /* ====================================================
         ASSIGNMENTS
      ==================================================== */

      if (!resAssig.ok) {
        throw new Error(
          await getApiError(
            resAssig,
            'Gagal memuat data penugasan.'
          )
        );
      }

      const dataAssig = await resAssig.json();

      const assignmentList =
        normalizeArray<Assignment>(
          dataAssig,
          ['assignments']
        );

      setAssignments(assignmentList);

      /* ====================================================
         TEACHERS
      ==================================================== */

      if (resTeach.ok) {
        const dataTeach = await resTeach.json();

        const teacherList =
          normalizeArray<Teacher>(
            dataTeach,
            ['teachers', 'teacher']
          );

        const filteredTeachers =
          teacherList.filter(
            (teacher) =>
              String(
                teacher.role || 'TEACHER'
              ).toUpperCase() !== 'ADMIN'
          );

        setTeachers(filteredTeachers);
      } else {
        console.error(
          'Gagal memuat ustadz/ustadzah:',
          await getApiError(
            resTeach,
            'Gagal memuat data guru.'
          )
        );

        setTeachers([]);
      }

      /* ====================================================
         SUBJECTS
      ==================================================== */

      if (resSubj.ok) {
        const dataSubj = await resSubj.json();

        const subjectList =
          normalizeArray<Subject>(
            dataSubj,
            ['subjects', 'subject']
          );

        const sdSubjects =
          subjectList.filter(
            (subject) =>
              !subject.level ||
              String(subject.level).toUpperCase() ===
                SCHOOL_LEVEL
          );

        setSubjects(sdSubjects);
      } else {
        console.error(
          'Gagal memuat mapel:',
          await getApiError(
            resSubj,
            'Gagal memuat mata pelajaran.'
          )
        );

        setSubjects([]);
      }

      /* ====================================================
         CLASSES
      ==================================================== */

      if (resClass.ok) {
        const dataClass = await resClass.json();

        const classList =
          normalizeArray<ClassRoom>(
            dataClass,
            [
              'classes',
              'classRooms',
              'classrooms',
            ]
          );

        const sdClasses = classList
          .filter(
            (item) =>
              !item.level ||
              String(item.level).toUpperCase() ===
                SCHOOL_LEVEL
          )
          .filter((item) => {
            const grade = Number(item.grade);

            return (
              Number.isInteger(grade) &&
              grade >= MIN_GRADE &&
              grade <= MAX_GRADE
            );
          })
          .filter(
            (item) => !isInactive(item.status)
          )
          .sort(
            (a, b) =>
              Number(a.grade) - Number(b.grade) ||
              a.name.localeCompare(b.name)
          );

        setClasses(sdClasses);
      } else {
        console.error(
          'Gagal memuat kelas:',
          await getApiError(
            resClass,
            'Gagal memuat data kelas.'
          )
        );

        setClasses([]);
      }
    } catch (error: unknown) {
      console.error(
        'Fetch assignments error:',
        error
      );

      setMessageType('error');

      setMessage(
        error instanceof Error
          ? error.message
          : 'Gagal memuat data.'
      );

      setAssignments([]);
      setTeachers([]);
      setSubjects([]);
      setClasses([]);
    } finally {
      setLoading(false);
    }
  };

  /* ==========================================================
     INITIAL LOAD
  ========================================================== */

  useEffect(() => {
    void fetchData();
  }, []);

  /* ==========================================================
     RESET FORM
  ========================================================== */

  const resetForm = () => {
    setTeacherId('');
    setSubjectId('');
    setClassName('');
    setJilid('');
  };

  /* ==========================================================
     CHANGE SUBJECT
  ========================================================== */

  const handleSubjectChange = (
    value: string
  ) => {
    setSubjectId(value);

    // Reset pilihan sebelumnya agar tidak tertukar
    // antara kelas sekolah dan jilid Tartili.
    setClassName('');
    setJilid('');
  };

  /* ==========================================================
     SUBMIT
  ========================================================== */

  const handleSubmit = async (
    e: FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    setMessage('');

    if (!teacherId) {
      setMessageType('error');
      setMessage(
        'Silakan pilih ustadz/ustadzah terlebih dahulu.'
      );
      return;
    }

    if (!subjectId || !selectedSubject) {
      setMessageType('error');
      setMessage(
        'Silakan pilih mata pelajaran terlebih dahulu.'
      );
      return;
    }

    if (isTartili) {
      const selectedJilid = Number(jilid);

      if (
        !Number.isInteger(selectedJilid) ||
        selectedJilid < MIN_JILID ||
        selectedJilid > MAX_JILID
      ) {
        setMessageType('error');
        setMessage(
          'Silakan pilih jilid Tartili 1 sampai 8.'
        );
        return;
      }
    } else {
      if (!className) {
        setMessageType('error');
        setMessage(
          'Silakan pilih kelas terlebih dahulu.'
        );
        return;
      }

      const selectedClass = classes.find(
        (item) => item.name === className
      );

      if (!selectedClass) {
        setMessageType('error');
        setMessage(
          'Kelas yang dipilih tidak valid.'
        );
        return;
      }
    }

    setSubmitting(true);

    try {
      const payload = isTartili
        ? {
            teacherId: Number(teacherId),
            subjectId: Number(subjectId),
            jilid: Number(jilid),
          }
        : {
            teacherId: Number(teacherId),
            subjectId: Number(subjectId),
            className,
          };

      const res = await fetch(
        '/api/assignments',
        {
          method: 'POST',

          headers: {
            'Content-Type': 'application/json',
          },

          body: JSON.stringify(payload),
        }
      );

      if (!res.ok) {
        throw new Error(
          await getApiError(
            res,
            'Gagal menyimpan penugasan.'
          )
        );
      }

      const result = await res.json();

      setMessageType('success');

      setMessage(
        result?.message ||
          'Penugasan berhasil disimpan.'
      );

      resetForm();

      await fetchData();
    } catch (error: unknown) {
      console.error(
        'Submit assignment error:',
        error
      );

      setMessageType('error');

      setMessage(
        error instanceof Error
          ? error.message
          : 'Terjadi kesalahan saat menyimpan penugasan.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  /* ==========================================================
     DELETE ASSIGNMENT
  ========================================================== */

  const handleDelete = async (
    assignment: Assignment
  ) => {
    const teacherName =
      assignment.teacher?.fullname ||
      'Ustadz/ustadzah';

    const subjectName =
      assignment.subject?.name ||
      'Mata pelajaran';

    const target = isTartiliSubject(subjectName)
      ? `Jilid ${assignment.jilid}`
      : `Kelas ${assignment.className}`;

    const confirmed = window.confirm(
      `Apakah Anda yakin ingin menghapus penugasan ini?\n\nGuru: ${teacherName}\nMata Pelajaran: ${subjectName}\nPenugasan: ${target}\n\nData guru dan mata pelajaran tidak akan dihapus.`
    );

    if (!confirmed) {
      return;
    }

    setDeletingId(assignment.id);
    setMessage('');

    try {
      const res = await fetch(
        `/api/assignments?id=${assignment.id}`,
        {
          method: 'DELETE',
          cache: 'no-store',
        }
      );

      if (!res.ok) {
        throw new Error(
          await getApiError(
            res,
            'Gagal menghapus penugasan.'
          )
        );
      }

      const result = await res.json();

      setMessageType('success');

      setMessage(
        result?.message ||
          'Penugasan berhasil dihapus.'
      );

      await fetchData();
    } catch (error: unknown) {
      console.error(
        'Delete assignment error:',
        error
      );

      setMessageType('error');

      setMessage(
        error instanceof Error
          ? error.message
          : 'Terjadi kesalahan saat menghapus penugasan.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  /* ==========================================================
     SEARCH FILTER
  ========================================================== */

  const filteredAssignments = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) {
      return assignments;
    }

    return assignments.filter((assignment) => {
      const teacherName =
        assignment.teacher?.fullname || '';

      const subjectName =
        assignment.subject?.name || '';

      const classValue =
        assignment.className || '';

      const jilidValue =
        assignment.jilid !== null &&
        assignment.jilid !== undefined
          ? `jilid ${assignment.jilid} ${getJilidLabel(
              assignment.jilid
            )}`
          : '';

      const targetValue =
        isTartiliSubject(subjectName)
          ? jilidValue
          : `kelas ${classValue}`;

      return [
        teacherName,
        subjectName,
        classValue,
        jilidValue,
        targetValue,
        assignment.academicYear || '',
      ].some((value) =>
        value.toLowerCase().includes(keyword)
      );
    });
  }, [assignments, search]);

  /* ==========================================================
     GROUP ASSIGNMENTS BY TEACHER
  ========================================================== */

  const groupedAssignments = useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string;
        teacherName: string;
        items: Assignment[];
      }
    >();

    filteredAssignments.forEach((assignment) => {
      const teacherName =
        assignment.teacher?.fullname ||
        'Ustadz/ustadzah tidak ditemukan';

      const teacherKey = String(
        assignment.teacher?.id ??
          assignment.teacherId ??
          `name:${teacherName.toLowerCase()}`
      );

      const existing = groups.get(teacherKey);

      if (existing) {
        existing.items.push(assignment);
      } else {
        groups.set(teacherKey, {
          key: teacherKey,
          teacherName,
          items: [assignment],
        });
      }
    });

    return Array.from(groups.values()).sort((a, b) =>
      a.teacherName.localeCompare(b.teacherName, 'id')
    );
  }, [filteredAssignments]);

  const [expandedTeacherIds, setExpandedTeacherIds] =
    useState<Set<string>>(new Set());

  const toggleTeacher = (teacherKey: string) => {
    setExpandedTeacherIds((current) => {
      const next = new Set(current);

      if (next.has(teacherKey)) {
        next.delete(teacherKey);
      } else {
        next.add(teacherKey);
      }

      return next;
    });
  };

  /* ==========================================================
     STATISTICS
  ========================================================== */

  const totalAssignments = assignments.length;

  const totalTeachers = teachers.length;

  const totalSubjects = subjects.length;

  const totalClasses = classes.length;

  const totalTartiliAssignments =
    assignments.filter(
      (item) =>
        isTartiliSubject(item.subject?.name)
    ).length;

  /* ==========================================================
     RENDER
  ========================================================== */

  return (
    <main className="min-h-screen bg-[#f0f0f1] text-[#1d2327]">

      {/* =====================================================
          HEADER
      ===================================================== */}

      <section className="mx-auto flex max-w-[1500px] flex-col gap-4 px-5 pt-6 sm:flex-row sm:items-start sm:justify-between sm:px-7 lg:px-10">
        <div>
          <h1 className="text-2xl font-normal text-[#1d2327]">
            Penugasan Ustadz &amp; Ustadzah
          </h1>

          <p className="mt-2 text-base leading-6 text-[#646970]">
            Atur pengampu mata pelajaran berdasarkan kelas sekolah
            atau jilid Tartili.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchData()}
          disabled={loading || submitting || deletingId !== null}
          className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-sm border border-[#2271b1] bg-[#f6f7f7] px-4 py-2 text-base text-[#2271b1] transition hover:bg-[#f0f6fc] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw
            size={18}
            className={loading ? 'animate-spin' : ''}
          />
          Perbarui
        </button>
      </section>

      {/* =====================================================
          CONTENT
      ===================================================== */}

      <div className="mx-auto max-w-[1500px] space-y-5 px-4 py-6 sm:px-6 lg:px-8">

        {/* ===================================================
            STATISTICS
        =================================================== */}

        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">

          <StatCard
            icon={BookOpen}
            label="Total Penugasan"
            value={totalAssignments}
            description="Seluruh penugasan tersimpan"
          />

          <StatCard
            icon={Users}
            label="Ustadz/Ustadzah"
            value={totalTeachers}
            description="Pengajar tersedia"
            positive
          />

          <StatCard
            icon={GraduationCap}
            label="Mata Pelajaran"
            value={totalSubjects}
            description="Mapel jenjang SD"
          />

          <StatCard
            icon={Layers}
            label="Penugasan Tartili"
            value={totalTartiliAssignments}
            description="Penugasan berdasarkan jilid"
            positive
          />

        </div>

        {/* ===================================================
            MESSAGE
        =================================================== */}

        {message && (
          <div
            className={`flex items-start gap-3 rounded-sm border px-4 py-3 text-sm font-medium ${
              messageType === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {messageType === 'success' ? (
              <CheckCircle2
                size={17}
                className="mt-0.5 shrink-0 text-emerald-600"
              />
            ) : (
              <AlertCircle
                size={17}
                className="mt-0.5 shrink-0 text-red-600"
              />
            )}

            <span className="flex-1">
              {message}
            </span>

            <button
              type="button"
              onClick={() => setMessage('')}
              className="opacity-50 transition hover:opacity-100"
              aria-label="Tutup pesan"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* ===================================================
            MAIN GRID
        =================================================== */}

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">

          {/* =================================================
              FORM
          ================================================= */}

          <section className="h-fit overflow-hidden rounded-sm border border-[#c3c4c7] bg-white">

            <div className="border-b border-[#dcdcde] bg-white px-5 py-5">
              <div className="flex items-center gap-3">

                <div className="flex h-10 w-10 items-center justify-center rounded-sm bg-[#2271b1] text-white">
                  <Plus size={19} />
                </div>

                <div>
                  <h2 className="text-sm font-bold text-[#1d2327]">
                    Tambah Penugasan
                  </h2>

                  <p className="mt-0.5 text-sm text-[#646970]">
                    Tentukan guru, mata pelajaran, dan target pengajaran.
                  </p>
                </div>

              </div>
            </div>

            <form
              onSubmit={handleSubmit}
              className="space-y-5 p-5"
            >

              {/* =================================================
                  TEACHER
              ================================================= */}

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-slate-600">
                  <Users
                    size={13}
                    className="text-[#2271b1]"
                  />

                  Ustadz / Ustadzah

                  <span className="text-red-500">*</span>
                </label>

                <div className="relative">
                  <select
                    value={teacherId}
                    onChange={(e) =>
                      setTeacherId(e.target.value)
                    }
                    required
                    disabled={
                      loading ||
                      teachers.length === 0
                    }
                    className="h-11 w-full appearance-none rounded-sm border border-[#c3c4c7] bg-slate-50/50 px-3 pr-9 text-sm font-medium text-slate-700 outline-none transition focus:border-[#2271b1] focus:bg-white focus:ring-4 focus:ring-[#2271b1]/20 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <option value="">
                      {loading
                        ? 'Memuat ustadz/ustadzah...'
                        : teachers.length === 0
                          ? 'Belum ada ustadz/ustadzah'
                          : '-- Pilih Ustadz / Ustadzah --'}
                    </option>

                    {teachers.map((teacher) => (
                      <option
                        key={teacher.id}
                        value={teacher.id}
                        disabled={isInactive(teacher.status)}
                      >
                        {teacher.fullname}
                        {isInactive(teacher.status)
                          ? ' — Nonaktif'
                          : ''}
                      </option>
                    ))}
                  </select>

                  <ChevronDown
                    size={14}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#646970]"
                  />
                </div>

                {teachers.length === 0 && !loading && (
                  <p className="mt-1.5 text-xs text-amber-600">
                    Belum ada data ustadz/ustadzah yang tersedia.
                  </p>
                )}
              </div>

              {/* =================================================
                  SUBJECT
              ================================================= */}

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-slate-600">
                  <BookOpen
                    size={13}
                    className="text-[#2271b1]"
                  />

                  Mata Pelajaran

                  <span className="text-red-500">*</span>
                </label>

                <div className="relative">
                  <select
                    value={subjectId}
                    onChange={(e) =>
                      handleSubjectChange(e.target.value)
                    }
                    required
                    disabled={
                      loading ||
                      subjects.length === 0
                    }
                    className="h-11 w-full appearance-none rounded-sm border border-[#c3c4c7] bg-slate-50/50 px-3 pr-9 text-sm font-medium text-slate-700 outline-none transition focus:border-[#2271b1] focus:bg-white focus:ring-4 focus:ring-[#2271b1]/20 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <option value="">
                      {loading
                        ? 'Memuat mata pelajaran...'
                        : subjects.length === 0
                          ? 'Belum ada mata pelajaran'
                          : '-- Pilih Mata Pelajaran --'}
                    </option>

                    {subjects.map((subject) => (
                      <option
                        key={subject.id}
                        value={subject.id}
                      >
                        {subject.name}
                        {isTartiliSubject(subject.name)
                          ? ' — Penugasan Jilid'
                          : ''}
                      </option>
                    ))}
                  </select>

                  <ChevronDown
                    size={14}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#646970]"
                  />
                </div>

                {subjects.length === 0 && !loading && (
                  <p className="mt-1.5 text-xs text-amber-600">
                    Belum ada mata pelajaran jenjang SD.
                  </p>
                )}
              </div>

              {/* =================================================
                  TARGET: TARTILI / CLASS
              ================================================= */}

              {isTartili ? (
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-slate-600">
                    <Layers
                      size={13}
                      className="text-[#2271b1]"
                    />

                    Jilid Tartili

                    <span className="text-red-500">*</span>
                  </label>

                  <div className="relative">
                    <select
                      value={jilid}
                      onChange={(e) =>
                        setJilid(e.target.value)
                      }
                      required
                      disabled={loading}
                      className="h-11 w-full appearance-none rounded-sm border border-[#c3c4c7] bg-slate-50/50 px-3 pr-9 text-sm font-semibold text-slate-700 outline-none transition focus:border-[#2271b1] focus:bg-white focus:ring-4 focus:ring-[#2271b1]/20 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <option value="">
                        -- Pilih Jilid Tartili --
                      </option>

                      {Array.from(
                        {
                          length:
                            MAX_JILID - MIN_JILID + 1,
                        },
                        (_, index) => index + MIN_JILID
                      ).map((number) => (
                        <option
                          key={number}
                          value={number}
                        >
                          {number <= 6
                            ? `Jilid ${number}`
                            : `Jilid ${number} — ${getJilidLabel(number)}`}
                        </option>
                      ))}
                    </select>

                    <ChevronDown
                      size={14}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#646970]"
                    />
                  </div>

                  <p className="mt-1.5 text-xs text-[#646970]">
                    Jilid 1–6 merupakan jilid dasar, jilid 7 materi Gharib, dan jilid 8 materi Tahsin.
                  </p>
                </div>
              ) : (
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-slate-600">
                    <GraduationCap
                      size={13}
                      className="text-[#2271b1]"
                    />

                    Kelas Target

                    <span className="text-red-500">*</span>
                  </label>

                  <div className="relative">
                    <select
                      value={className}
                      onChange={(e) =>
                        setClassName(e.target.value)
                      }
                      required
                      disabled={
                        loading ||
                        !subjectId ||
                        classes.length === 0
                      }
                      className="h-11 w-full appearance-none rounded-sm border border-[#c3c4c7] bg-slate-50/50 px-3 pr-9 text-sm font-semibold text-slate-700 outline-none transition focus:border-[#2271b1] focus:bg-white focus:ring-4 focus:ring-[#2271b1]/20 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <option value="">
                        {!subjectId
                          ? 'Pilih mata pelajaran terlebih dahulu'
                          : loading
                            ? 'Memuat kelas...'
                            : classes.length === 0
                              ? 'Belum ada kelas SD'
                              : '-- Pilih Kelas --'}
                      </option>

                      {classes.map((item) => (
                        <option
                          key={item.id}
                          value={item.name}
                        >
                          Kelas {item.name}
                          {item.grade
                            ? ` — Tingkat ${item.grade}`
                            : ''}
                        </option>
                      ))}
                    </select>

                    <ChevronDown
                      size={14}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#646970]"
                    />
                  </div>

                  {classes.length === 0 && !loading && (
                    <p className="mt-1.5 text-xs text-amber-600">
                      Belum ada kelas SD. Tambahkan kelas melalui menu Manajemen Kelas.
                    </p>
                  )}
                </div>
              )}

              {/* =================================================
                  INFO
              ================================================= */}

              <div
                className={`rounded-sm border p-3 ${
                  isTartili
                    ? 'border-blue-100 bg-blue-50/60'
                    : 'border-emerald-100 bg-emerald-50/60'
                }`}
              >
                <div className="flex items-start gap-2">
                  <ShieldCheck
                    size={15}
                    className="mt-0.5 shrink-0 text-[#2271b1]"
                  />

                  <div className="text-xs leading-5 text-[#2271b1]">
                    {isTartili ? (
                      <>
                        Penugasan Tartili menggunakan jilid 1–8.
                        Data penugasan tidak terikat pada kelas sekolah.
                      </>
                    ) : (
                      <>
                        Penugasan mata pelajaran reguler menggunakan
                        kelas sekolah SD 1–6.
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* =================================================
                  SUBMIT
              ================================================= */}

              <button
                type="submit"
                disabled={
                  submitting ||
                  loading ||
                  !teacherId ||
                  !subjectId ||
                  (isTartili
                    ? !jilid
                    : !className)
                }
                className="flex h-11 w-full items-center justify-center gap-2 rounded-sm bg-[#2271b1] text-sm font-bold text-white transition hover:bg-[#135e96] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2
                      size={16}
                      className="animate-spin"
                    />
                    Menyimpan...
                  </>
                ) : (
                  <>
                    <Check size={16} />
                    Simpan Penugasan
                  </>
                )}
              </button>

            </form>
          </section>

          {/* =================================================
              ASSIGNMENT LIST
          ================================================= */}

          <section className="min-w-0">

            {/* =================================================
                LIST HEADER
            ================================================= */}

            <div className="mb-3 rounded-sm border border-[#c3c4c7] bg-white p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">

                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-[#f0f6fc] text-[#2271b1]">
                    <BookOpen size={18} />
                  </div>

                  <div>
                    <h2 className="text-sm font-bold text-[#1d2327]">
                      Daftar Penugasan
                    </h2>

                    <p className="text-xs text-[#646970]">
                      {filteredAssignments.length} dari{' '}
                      {assignments.length} penugasan
                    </p>
                  </div>
                </div>

                <div className="relative">
                  <Search
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#646970]"
                  />

                  <input
                    type="search"
                    value={search}
                    onChange={(e) =>
                      setSearch(e.target.value)
                    }
                    placeholder="Cari guru, mapel, kelas, jilid..."
                    className="h-10 w-full rounded-sm border border-[#c3c4c7] bg-slate-50/70 pl-9 pr-3 text-sm outline-none transition placeholder:text-[#646970] focus:border-[#2271b1] focus:bg-white focus:ring-4 focus:ring-[#2271b1]/20 sm:w-80"
                  />
                </div>

              </div>
            </div>

            {/* =================================================
                GROUPED ASSIGNMENT LIST
            ================================================= */}

            <div className="overflow-hidden rounded-sm border border-[#c3c4c7] bg-white">

              {loading ? (
                <LoadingState />
              ) : assignments.length === 0 ? (
                <EmptyState />
              ) : filteredAssignments.length === 0 ? (
                <SearchEmptyState />
              ) : (
                <div className="divide-y divide-slate-200">
                  {groupedAssignments.map((group) => {
                    const isExpanded =
                      expandedTeacherIds.has(group.key) ||
                      search.trim().length > 0;

                    const uniqueSubjectCount = new Set(
                      group.items.map(
                        (item) =>
                          item.subject?.id ??
                          item.subjectId ??
                          item.subject?.name ??
                          'unknown'
                      )
                    ).size;

                    return (
                      <div key={group.key}>
                        <button
                          type="button"
                          onClick={() => toggleTeacher(group.key)}
                          aria-expanded={isExpanded}
                          className="flex w-full items-center gap-3 px-4 py-4 text-left transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2271b1]"
                        >
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-[#f0f6fc] text-[#2271b1]">
                            <Users size={18} strokeWidth={1.7} />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-[#1d2327]">
                              {group.teacherName}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#646970]">
                              <span>Pengampu</span>
                              <span aria-hidden="true">•</span>
                              <span>
                                {group.items.length} penugasan
                              </span>
                              <span aria-hidden="true">•</span>
                              <span>
                                {uniqueSubjectCount} mata pelajaran
                              </span>
                            </div>
                          </div>

                          <span className="hidden rounded-sm border border-[#c3c4c7] bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 sm:inline-flex">
                            {isExpanded ? 'Tutup daftar' : 'Lihat daftar'}
                          </span>

                          <ChevronDown
                            size={19}
                            className={`shrink-0 text-[#646970] transition-transform duration-200 ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {isExpanded && (
                          <div className="border-t border-slate-100 bg-[#fafafa] px-4 py-3 sm:pl-[68px]">
                            <div className="space-y-2">
                              {group.items.map((assignment) => {
                                const subjectName =
                                  assignment.subject?.name || '';

                                const tartili =
                                  isTartiliSubject(subjectName);

                                const validJilid =
                                  Number.isInteger(assignment.jilid) &&
                                  Number(assignment.jilid) >= MIN_JILID &&
                                  Number(assignment.jilid) <= MAX_JILID;

                                return (
                                  <div
                                    key={assignment.id}
                                    className="flex flex-col gap-3 rounded-sm border border-slate-200 bg-white p-3 sm:flex-row sm:items-center"
                                  >
                                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                                      <div
                                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-sm ${
                                          tartili
                                            ? 'bg-blue-50 text-[#2271b1]'
                                            : 'bg-emerald-50 text-emerald-700'
                                        }`}
                                      >
                                        <BookOpen size={15} />
                                      </div>

                                      <div className="min-w-0 flex-1">
                                        <div className="font-semibold text-sm text-[#1d2327]">
                                          {subjectName ||
                                            'Mapel tidak ditemukan'}
                                        </div>
                                        <div className="mt-1 text-xs text-[#646970]">
                                          {tartili ? (
                                            <span>
                                              {validJilid
                                                ? getJilidLabel(
                                                    Number(assignment.jilid)
                                                  )
                                                : 'Jilid tidak valid'}
                                            </span>
                                          ) : (
                                            <span>
                                              {assignment.className
                                                ? `Kelas ${assignment.className}`
                                                : 'Kelas belum diatur'}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </div>

                                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                                      {tartili ? (
                                        <span className="inline-flex items-center rounded-sm border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#2271b1]">
                                          {validJilid
                                            ? `Jilid ${assignment.jilid}`
                                            : 'Jilid tidak valid'}
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center rounded-sm border border-[#c3c4c7] bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-600">
                                          {assignment.className
                                            ? `Kelas ${assignment.className}`
                                            : 'Kelas belum diatur'}
                                        </span>
                                      )}

                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleDelete(assignment)
                                        }
                                        disabled={
                                          deletingId !== null ||
                                          submitting
                                        }
                                        title="Hapus penugasan"
                                        aria-label={`Hapus penugasan ${subjectName}`}
                                        className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-sm border border-red-200 bg-white px-3 text-xs font-semibold text-red-600 transition hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                                      >
                                        {deletingId === assignment.id ? (
                                          <Loader2
                                            size={14}
                                            className="animate-spin"
                                          />
                                        ) : (
                                          <Trash2 size={14} />
                                        )}
                                        <span>
                                          {deletingId === assignment.id
                                            ? 'Menghapus'
                                            : 'Hapus'}
                                        </span>
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* =================================================
                FOOTNOTE
            ================================================= */}

            {!loading && assignments.length > 0 && (
              <p className="mt-3 text-xs leading-5 text-[#646970]">
                Penghapusan hanya menghapus hubungan penugasan guru
                dengan mata pelajaran dan kelas atau jilid. Data guru
                dan mata pelajaran tetap tersimpan.
              </p>
            )}

          </section>
        </div>
      </div>

      {/* =====================================================
          GLOBAL STYLE
      ===================================================== */}

      <style jsx global>{`
        * {
          box-sizing: border-box;
        }

        input,
        textarea,
        select,
        button {
          font-family: inherit;
        }

        ::selection {
          background: #c5d9ed;
        }

        input[type='search']::-webkit-search-cancel-button {
          display: none;
        }

        button {
          -webkit-tap-highlight-color: transparent;
        }
      `}</style>
    </main>
  );
}

/* ============================================================
   STAT CARD
============================================================ */

function StatCard({
  icon: Icon,
  label,
  value,
  description,
  positive,
}: {
  icon: ComponentType<{
    size?: number;
    strokeWidth?: number;
  }>;
  label: string;
  value: number;
  description: string;
  positive?: boolean;
}) {
  return (
    <div className="relative overflow-hidden rounded-sm border border-[#c3c4c7] bg-white p-4 transition">

      <div className="flex items-center gap-3">

        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-sm ${
            positive
              ? 'bg-[#f0f6fc] text-[#2271b1]'
              : 'bg-slate-100 text-[#646970]'
          }`}
        >
          <Icon
            size={18}
            strokeWidth={1.7}
          />
        </div>

        <div className="min-w-0">
          <div className="text-xs font-bold uppercase tracking-[0.08em] text-[#646970]">
            {label}
          </div>

          <div className="mt-0.5 text-xl font-bold tracking-tight text-[#1d2327]">
            {value}
          </div>

          <div className="truncate text-xs text-[#646970]">
            {description}
          </div>
        </div>

      </div>
    </div>
  );
}

/* ============================================================
   LOADING
============================================================ */

function LoadingState() {
  return (
    <div className="flex min-h-[420px] flex-col items-center justify-center">

      <div className="flex h-14 w-14 items-center justify-center rounded-sm bg-blue-50">
        <Loader2
          size={24}
          className="animate-spin text-[#2271b1]"
        />
      </div>

      <p className="mt-4 text-sm font-semibold text-[#646970]">
        Memuat data penugasan...
      </p>

      <p className="mt-1 text-xs text-[#646970]">
        Menghubungkan ke database akademik
      </p>

    </div>
  );
}

/* ============================================================
   EMPTY
============================================================ */

function EmptyState() {
  return (
    <div className="flex min-h-[420px] flex-col items-center justify-center px-5 text-center">

      <div className="flex h-16 w-16 items-center justify-center rounded-sm bg-slate-100 text-[#646970]">
        <BookOpen
          size={28}
          strokeWidth={1.4}
        />
      </div>

      <h3 className="mt-4 text-sm font-bold text-slate-700">
        Belum Ada Penugasan
      </h3>

      <p className="mt-1 max-w-xs text-sm leading-6 text-[#646970]">
        Belum terdapat penugasan ustadz/ustadzah dan mata pelajaran
        dalam sistem.
      </p>

    </div>
  );
}

/* ============================================================
   SEARCH EMPTY
============================================================ */

function SearchEmptyState() {
  return (
    <div className="flex min-h-[420px] flex-col items-center justify-center px-5 text-center">

      <div className="flex h-16 w-16 items-center justify-center rounded-sm bg-slate-100 text-[#646970]">
        <Search
          size={26}
          strokeWidth={1.5}
        />
      </div>

      <h3 className="mt-4 text-sm font-bold text-slate-700">
        Data Tidak Ditemukan
      </h3>

      <p className="mt-1 max-w-xs text-sm leading-6 text-[#646970]">
        Coba gunakan nama ustadz/ustadzah, mata pelajaran, kelas,
        atau jilid yang berbeda.
      </p>

    </div>
  );
}
