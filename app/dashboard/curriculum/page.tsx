
'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';

import {
  BookOpen,
  ChevronDown,
  Info,
  Layers3,
  Loader2,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';

/* ============================================================
   KONFIGURASI SEKOLAH
============================================================ */

const SCHOOL_LEVEL = 'SD';

const GRADES = [1, 2, 3, 4, 5, 6];

/**
 * KETENTUAN TARTILI:
 * Jilid 1 sampai 8 saja.
 * Jilid 7 = Gharib.
 * Jilid 8 = Tahsin.
 */
const MIN_TARTILI_JILID = 1;
const MAX_TARTILI_JILID = 8;

const JILIDS = Array.from(
  { length: MAX_TARTILI_JILID - MIN_TARTILI_JILID + 1 },
  (_, index) => index + MIN_TARTILI_JILID
);

const SEMESTERS = [1, 2];

/* ============================================================
   TYPES
============================================================ */

type TP = {
  id: number;
  code: string;
  description: string;
};

type CP = {
  id: number;
  code: string;
  description: string;
  subjectId?: number | null;
  grade?: number | null;
  jilid?: number | null;
  jilidLabel?: string | null;
  grouping?: 'JILID' | 'KELAS';
  semester?: number | null;
  subject?: {
    id?: number;
    name: string;
    level?: string | null;
  } | null;
  tps?: TP[];
};

type Subject = {
  id: number;
  name: string;
  level?: string | null;
};

type MessageType = 'success' | 'error' | '';

type EditType = 'CP' | 'TP';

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

  if (data && typeof data === 'object') {
    const objectData = data as Record<string, unknown>;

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

function normalizeText(value: unknown): string {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function isTartili(value: unknown): boolean {
  return normalizeText(value) === 'tartili';
}

function isTahfidz(value: unknown): boolean {
  return normalizeText(value) === "tahfidz al qur'an";
}

/**
 * Mengambil angka kelas/jilid dari data CP.
 * Untuk Tartili, gunakan jilid terlebih dahulu.
 */
function getCPGrade(cp: CP, tartili: boolean): number {
  const value = tartili
    ? cp.jilid ?? cp.grade
    : cp.grade;

  return Number(value);
}

/**
 * Label kelas dan jilid.
 */
function formatGrade(grade: number, tartili: boolean): string {
  if (!tartili) {
    return `Kelas ${grade}`;
  }

  if (grade === 7) {
    return 'Jilid 7 — Gharib';
  }

  if (grade === 8) {
    return 'Jilid 8 — Tahsin';
  }

  return `Jilid ${grade}`;
}

/**
 * Label untuk data CP yang diterima dari API.
 */
function getCPDisplayLabel(cp: CP, tartili: boolean): string {
  if (tartili && cp.jilidLabel) {
    return cp.jilidLabel;
  }

  return formatGrade(getCPGrade(cp, tartili), tartili);
}

async function readApi(response: Response, fallback: string) {
  let data: any;

  try {
    data = await response.json();
  } catch {
    throw new Error(
      `${fallback} Respons server tidak valid (HTTP ${response.status}).`
    );
  }

  if (!response.ok || data?.success === false) {
    throw new Error(
      typeof data?.message === 'string'
        ? data.message
        : fallback
    );
  }

  return data;
}

/* ============================================================
   PAGE
============================================================ */

export default function CurriculumPage() {
  const fetchVersion = useRef(0);
  const mutationBusy = useRef(false);
  const referenceController = useRef<AbortController | null>(null);

  /* ==========================================================
     STATE UTAMA
  ========================================================== */

  const [selectedGrade, setSelectedGrade] = useState(1);
  const [classrooms, setClassrooms] = useState<Array<{id: number; name: string; grade: number; level?: string; status?: string}>>([]);
  const [selectedRoom, setSelectedRoom] = useState('');
  const [selectedSemester, setSelectedSemester] = useState(1);

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [cps, setCps] = useState<CP[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);

  const tartili = isTartili(selectedSubject?.name);
  const tahfidz = isTahfidz(selectedSubject?.name);

  const gradeOptions = tartili ? JILIDS : GRADES;
  const gradeLabel = tartili ? 'Jilid' : 'Kelas';

  const selectedGradeLabel = tartili ? formatGrade(selectedGrade, true) : classrooms.find(room => String(room.id) === selectedRoom)?.name || formatGrade(selectedGrade, false);

  /* ==========================================================
     FORM TAMBAH CP
  ========================================================== */

  const [cpDesc, setCpDesc] = useState('');

  /* ==========================================================
     FORM TAMBAH TP
  ========================================================== */

  const [activeCpIdForTp, setActiveCpIdForTp] = useState<number | null>(null);
  const [tpDesc, setTpDesc] = useState('');

  /* ==========================================================
     FORM EDIT CP
  ========================================================== */

  const [editingCPId, setEditingCPId] = useState<number | null>(null);
  const [editCPDesc, setEditCPDesc] = useState('');

  /* ==========================================================
     FORM EDIT TP
  ========================================================== */

  const [editingTPId, setEditingTPId] = useState<number | null>(null);
  const [editTPDesc, setEditTPDesc] = useState('');

  /* ==========================================================
     UI STATE
  ========================================================== */

  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(true);

  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState<MessageType>('');

  const [preparingTahfidz, setPreparingTahfidz] = useState(false);
  const [targetMessage, setTargetMessage] = useState('');

  const disabled = loading || loadingData || preparingTahfidz;

  const control =
    'mt-2 w-full rounded-sm border border-[#8c8f94] bg-white px-3 py-2.5 text-base disabled:opacity-50';

  /* ==========================================================
     MESSAGE
  ========================================================== */

  const clearMessage = () => {
    setMessage('');
    setMessageType('');
  };

  const showMessage = (type: MessageType, text: string) => {
    setMessageType(type);
    setMessage(text);
  };

  /* ==========================================================
     FETCH DATA
  ========================================================== */

  const fetchData = useCallback(async () => {
    referenceController.current?.abort();

    const controller = new AbortController();
    referenceController.current = controller;

    const version = ++fetchVersion.current;

    try {
      setLoadingData(true);

      const [curriculumRes, classesRes, subjectsRes] = await Promise.all([
        fetch('/api/curriculum', {
          cache: 'no-store',
          signal: controller.signal,
        }),
        fetch('/api/classes', { cache: 'no-store', signal: controller.signal }),
        fetch(`/api/subjects?level=${encodeURIComponent(SCHOOL_LEVEL)}`, {
          cache: 'no-store',
          signal: controller.signal,
        }),
      ]);

      const [subjectsData, curriculumData, classesData] = await Promise.all([
        readApi(subjectsRes, 'Gagal memuat mata pelajaran.'),
        readApi(curriculumRes, 'Gagal memuat data kurikulum.'),
        readApi(classesRes, 'Gagal memuat daftar kelas.'),
      ]);

      if (version !== fetchVersion.current || controller.signal.aborted) {
        return;
      }

      const subjectList = normalizeArray<Subject>(subjectsData, [
        'subjects',
        'subject',
      ]);

      const sdSubjects = subjectList
        .filter(subject => {
          return (
            !subject.level ||
            String(subject.level).trim().toUpperCase() === SCHOOL_LEVEL
          );
        })
        .sort((a, b) => a.name.localeCompare(b.name, 'id'));

      setSubjects(sdSubjects);
      setClassrooms(normalizeArray<{id: number; name: string; grade: number; level?: string; status?: string}>(classesData, ['classes', 'classRooms']).filter(room => (!room.level || room.level.trim().toUpperCase() === SCHOOL_LEVEL) && GRADES.includes(Number(room.grade)) && !['inactive','nonaktif','non-aktif','tidak aktif'].includes(String(room.status ?? '').trim().toLowerCase())).sort((a,b) => Number(a.grade)-Number(b.grade) || a.name.localeCompare(b.name,'id',{numeric:true})));

      const curriculumList = normalizeArray<CP>(curriculumData, [
        'cps',
        'curriculum',
        'curriculums',
      ]);

      const sdCurriculum = curriculumList.filter(cp => {
        const subjectId = Number(cp.subjectId ?? cp.subject?.id);

        const subject = sdSubjects.find(
          item => item.id === subjectId
        );

        if (!subject || !SEMESTERS.includes(Number(cp.semester))) {
          return false;
        }

        const subjectIsTartili = isTartili(subject.name);

        const grade = getCPGrade(cp, subjectIsTartili);

        if (!Number.isSafeInteger(grade)) {
          return false;
        }

        /**
         * Validasi kelas dan jilid:
         * Tartili hanya 1–8.
         * Mapel lain hanya kelas 1–6.
         */
        if (subjectIsTartili) {
          return (
            grade >= MIN_TARTILI_JILID &&
            grade <= MAX_TARTILI_JILID
          );
        }

        return GRADES.includes(grade);
      });

      setCps(sdCurriculum);

      setSelectedSubject(current => {
        if (!current) return null;

        return sdSubjects.find(
          item => item.id === current.id
        ) || null;
      });
    } catch (error) {
      if (version !== fetchVersion.current || controller.signal.aborted) {
        return;
      }

      console.error('FETCH CURRICULUM ERROR:', error);

      setSubjects([]);
      setCps([]);

      showMessage(
        'error',
        error instanceof Error
          ? error.message
          : 'Gagal mengambil data kurikulum dari server.'
      );
    } finally {
      if (version === fetchVersion.current) {
        setLoadingData(false);
      }
    }
  }, []);

  useEffect(() => {
    void fetchData();

    return () => {
      fetchVersion.current++;
      referenceController.current?.abort();
    };
  }, [fetchData]);

  /* ==========================================================
     CP UNTUK MAPEL + KELAS/JILID + SEMESTER AKTIF
  ========================================================== */

  const currentSubjectCPs = useMemo(() => {
    if (!selectedSubject) return [];

    const subjectIsTartili = isTartili(selectedSubject.name);

    return cps
      .filter(cp => {
        const matchByName =
          normalizeText(cp.subject?.name) ===
          normalizeText(selectedSubject.name);

        const matchSubject =
          cp.subjectId != null || cp.subject?.id != null
            ? Number(cp.subjectId ?? cp.subject?.id) === selectedSubject.id
            : matchByName;

        const cpGrade = getCPGrade(cp, subjectIsTartili);

        const matchGrade = cpGrade === selectedGrade;

        const cpSemester =
          cp.semester === undefined || cp.semester === null
            ? 1
            : Number(cp.semester);

        return (
          matchSubject &&
          matchGrade &&
          cpSemester === selectedSemester
        );
      })
      .sort((a, b) => a.id - b.id);
  }, [cps, selectedSubject, selectedGrade, selectedSemester]);

  /* ==========================================================
     RESET FORM
  ========================================================== */

  const resetEditForms = () => {
    setEditingCPId(null);
    setEditCPDesc('');
    setEditingTPId(null);
    setEditTPDesc('');
  };

  /* ==========================================================
     PILIH MAPEL
  ========================================================== */

  const handleSelectSubject = (subject: Subject) => {
    if (mutationBusy.current) return;

    setSelectedSubject(subject);
    setSelectedGrade(1); setSelectedRoom('');
    setSelectedSemester(1);

    setCpDesc('');
    setTpDesc('');
    setActiveCpIdForTp(null);

    setTargetMessage('');
    resetEditForms();
    clearMessage();
  };

  /* ==========================================================
     KEMBALI KE DAFTAR MAPEL
  ========================================================== */

  const handleBack = () => {
    if (mutationBusy.current) return;

    setSelectedSubject(null);
    setSelectedGrade(1); setSelectedRoom('');
    setSelectedSemester(1);

    setCpDesc('');
    setTpDesc('');
    setActiveCpIdForTp(null);

    setTargetMessage('');
    resetEditForms();
    clearMessage();
  };

  /* ==========================================================
     GANTI KELAS / JILID
  ========================================================== */

  const handleGradeChange = (value: number) => {
    if (mutationBusy.current || !gradeOptions.includes(value)) {
      return;
    }

    setSelectedGrade(value);
    setCpDesc('');
    setTpDesc('');
    setActiveCpIdForTp(null);

    resetEditForms();
    clearMessage();
  };

  /* ==========================================================
     GANTI SEMESTER
  ========================================================== */

  const handleSemesterChange = (value: number) => {
    if (mutationBusy.current || !SEMESTERS.includes(value)) {
      return;
    }

    setSelectedSemester(value);
    setCpDesc('');
    setTpDesc('');
    setActiveCpIdForTp(null);

    resetEditForms();
    clearMessage();
  };

  /* ==========================================================
     SIMPAN CP BARU
  ========================================================== */

  const handleSaveCP = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (mutationBusy.current || loadingData) return;

    clearMessage();

    if (!selectedSubject) {
      showMessage('error', 'Silakan pilih mata pelajaran terlebih dahulu.');
      return;
    }

    const subjectIsTartili = isTartili(selectedSubject.name);

    const validGrades = subjectIsTartili ? JILIDS : GRADES;

    if (!validGrades.includes(selectedGrade)) {
      showMessage(
        'error',
        subjectIsTartili
          ? 'Jilid Tartili hanya tersedia dari jilid 1 sampai 8.'
          : 'Kelas hanya tersedia dari kelas 1 sampai 6.'
      );
      return;
    }

    if (!SEMESTERS.includes(selectedSemester)) {
      showMessage('error', 'Semester tidak valid.');
      return;
    }

    const cleanDescription = cpDesc.trim();

    if (!cleanDescription) {
      showMessage('error', 'Deskripsi Capaian Pembelajaran belum diisi.');
      return;
    }

    if (cleanDescription.length > 5000) {
      showMessage('error', 'Deskripsi CP maksimal 5000 karakter.');
      return;
    }

    mutationBusy.current = true;
    setLoading(true);

    try {
      const response = await fetch('/api/curriculum', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'CREATE_CP',
          subjectId: selectedSubject.id,
          grade: selectedGrade,

          // Parameter jilid hanya dikirim untuk mapel Tartili.
          ...(subjectIsTartili
            ? { jilid: selectedGrade }
            : {}),

          semester: selectedSemester,
          description: cleanDescription,
        }),
      });

      const result = await readApi(
        response,
        'Gagal menyimpan Capaian Pembelajaran.'
      );

      setCpDesc('');

      showMessage(
        'success',
        result.message || 'Capaian Pembelajaran berhasil ditambahkan.'
      );

      await fetchData();
    } catch (error) {
      console.error('CREATE CP ERROR:', error);

      showMessage(
        'error',
        error instanceof Error
          ? error.message
          : 'Terjadi kesalahan saat menyimpan CP.'
      );
    } finally {
      mutationBusy.current = false;
      setLoading(false);
    }
  };

  /* ==========================================================
     SIMPAN TP BARU
  ========================================================== */

  const handleSaveTP = async (cpId: number) => {
    if (mutationBusy.current || loadingData) return;

    clearMessage();

    if (!Number.isInteger(cpId) || cpId <= 0) {
      showMessage('error', 'ID Capaian Pembelajaran tidak valid.');
      return;
    }

    const cleanDescription = tpDesc.trim();

    if (!cleanDescription) {
      showMessage('error', 'Deskripsi Tujuan Pembelajaran belum diisi.');
      return;
    }

    if (cleanDescription.length > 2000) {
      showMessage('error', 'Deskripsi TP maksimal 2000 karakter.');
      return;
    }

    mutationBusy.current = true;
    setLoading(true);

    try {
      const response = await fetch('/api/curriculum', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'CREATE_TP',
          cpId,
          description: cleanDescription,
        }),
      });

      const result = await readApi(
        response,
        'Gagal menyimpan Tujuan Pembelajaran.'
      );

      setTpDesc('');
      setActiveCpIdForTp(null);

      showMessage(
        'success',
        result.message || 'Tujuan Pembelajaran berhasil ditambahkan.'
      );

      await fetchData();
    } catch (error) {
      console.error('CREATE TP ERROR:', error);

      showMessage(
        'error',
        error instanceof Error
          ? error.message
          : 'Terjadi kesalahan saat menyimpan TP.'
      );
    } finally {
      mutationBusy.current = false;
      setLoading(false);
    }
  };

  /* ==========================================================
     MULAI EDIT CP
  ========================================================== */

  const handleStartEditCP = (cp: CP) => {
    if (mutationBusy.current || disabled) return;

    setEditingCPId(cp.id);
    setEditCPDesc(cp.description);

    setEditingTPId(null);
    setEditTPDesc('');

    setActiveCpIdForTp(null);
    setTpDesc('');

    clearMessage();
  };

  /* ==========================================================
     MULAI EDIT TP
  ========================================================== */

  const handleStartEditTP = (tp: TP) => {
    if (mutationBusy.current || disabled) return;

    setEditingTPId(tp.id);
    setEditTPDesc(tp.description);

    setEditingCPId(null);
    setEditCPDesc('');

    setActiveCpIdForTp(null);
    setTpDesc('');

    clearMessage();
  };

  /* ==========================================================
     BATAL EDIT
  ========================================================== */

  const handleCancelEdit = () => {
    if (mutationBusy.current) return;

    resetEditForms();
    clearMessage();
  };

  /* ==========================================================
     UPDATE CP / TP
  ========================================================== */

  const handleUpdate = async (
    id: number,
    type: EditType,
    description: string
  ) => {
    if (mutationBusy.current || loadingData) return;

    clearMessage();

    if (!Number.isInteger(id) || id <= 0) {
      showMessage('error', `ID ${type} tidak valid.`);
      return;
    }

    const cleanDescription = description.trim();

    if (!cleanDescription) {
      showMessage('error', `Deskripsi ${type} tidak boleh kosong.`);
      return;
    }

    const maxLength = type === 'CP' ? 5000 : 2000;

    if (cleanDescription.length > maxLength) {
      showMessage(
        'error',
        `Deskripsi ${type} maksimal ${maxLength} karakter.`
      );
      return;
    }

    mutationBusy.current = true;
    setLoading(true);

    try {
      const response = await fetch('/api/curriculum', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'UPDATE',
          type,
          id,
          description: cleanDescription,
        }),
      });

      const result = await readApi(
        response,
        `Gagal memperbarui ${type}.`
      );

      resetEditForms();

      showMessage(
        'success',
        result.message || `${type} berhasil diperbarui.`
      );

      await fetchData();
    } catch (error) {
      console.error(`UPDATE ${type} ERROR:`, error);

      showMessage(
        'error',
        error instanceof Error
          ? error.message
          : `Terjadi kesalahan saat memperbarui ${type}.`
      );
    } finally {
      mutationBusy.current = false;
      setLoading(false);
    }
  };

  /* ==========================================================
     HAPUS CP / TP
  ========================================================== */

  const handleDelete = async (id: number, type: EditType) => {
    if (mutationBusy.current || loadingData) return;

    if (!Number.isInteger(id) || id <= 0) {
      showMessage('error', `ID ${type} tidak valid.`);
      return;
    }

    const confirmed = window.confirm(
      `Apakah Anda yakin ingin menghapus ${type} ini?`
    );

    if (!confirmed) return;

    clearMessage();

    mutationBusy.current = true;
    setLoading(true);

    try {
      const response = await fetch('/api/curriculum', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'DELETE',
          type,
          id,
        }),
      });

      const result = await readApi(
        response,
        `Gagal menghapus ${type}.`
      );

      if (type === 'CP' && activeCpIdForTp === id) {
        setActiveCpIdForTp(null);
        setTpDesc('');
      }

      if (type === 'CP' && editingCPId === id) {
        setEditingCPId(null);
        setEditCPDesc('');
      }

      if (type === 'TP' && editingTPId === id) {
        setEditingTPId(null);
        setEditTPDesc('');
      }

      showMessage(
        'success',
        result.message || `${type} berhasil dihapus.`
      );

      await fetchData();
    } catch (error) {
      console.error(`DELETE ${type} ERROR:`, error);

      showMessage(
        'error',
        error instanceof Error
          ? error.message
          : `Terjadi kesalahan saat menghapus ${type}.`
      );
    } finally {
      mutationBusy.current = false;
      setLoading(false);
    }
  };

  /* ==========================================================
     SIAPKAN TARGET TAHFIDZ
  ========================================================== */

  async function prepareTahfidzTargets() {
    if (
      preparingTahfidz ||
      loading ||
      loadingData ||
      mutationBusy.current
    ) {
      return;
    }

    setPreparingTahfidz(true);
    setTargetMessage('');

    mutationBusy.current = true;

    try {
      const response = await fetch('/api/tahfidz/targets', {
        method: 'POST',
      });

      const contentType = response.headers.get('content-type') || '';

      if (
        response.redirected ||
        !contentType.includes('application/json')
      ) {
        throw new Error(
          response.status === 404
            ? 'API target Tahfidz belum terpasang. Pastikan app/api/tahfidz/targets/route.ts sudah tersedia dan ter-deploy.'
            : `Server mengembalikan halaman, bukan data target (HTTP ${response.status}). Periksa sesi login dan endpoint target Tahfidz.`
        );
      }

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || 'Gagal menyiapkan target Tahfidz.'
        );
      }

      setTargetMessage(
        result.message || 'Target Tahfidz berhasil disiapkan.'
      );

      await fetchData();
    } catch (error) {
      setTargetMessage(
        error instanceof Error
          ? error.message
          : 'Gagal memproses target.'
      );
    } finally {
      mutationBusy.current = false;
      setPreparingTahfidz(false);
    }
  }

  /* ==========================================================
     RENDER
  ========================================================== */

  return (
    <main className="min-h-screen bg-[#f0f0f1] p-4 text-[#1d2327] sm:p-6">
      <div className="mx-auto max-w-6xl space-y-5">

        {/* HEADER */}

        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">
              Materi Pembelajaran
            </h1>

            <p className="mt-2 text-[#646970]">
              Lihat dan kelola materi yang digunakan untuk penilaian.
            </p>
          </div>

          <a
            href="/dashboard/assessment"
            className="rounded-sm bg-[#2271b1] px-4 py-2.5 font-semibold text-white hover:bg-[#135e96]"
          >
            Buka Input Asesmen
          </a>
        </header>

        {/* PILIHAN MATERI */}

        <section className="border border-[#c3c4c7] bg-white p-5">
          <h2 className="mb-4 font-semibold">
            Pilih materi yang ingin dilihat
          </h2>

          <div className="grid gap-4 md:grid-cols-3">
            <label className="font-semibold">
              1. Mata pelajaran

              <select
                disabled={disabled}
                className={control}
                value={selectedSubject?.id ?? ''}
                onChange={event => {
                  const subject = subjects.find(
                    item => item.id === Number(event.target.value)
                  );

                  if (subject) {
                    handleSelectSubject(subject);
                  } else {
                    handleBack();
                  }
                }}
              >
                <option value="">Pilih mata pelajaran</option>

                {subjects.map(subject => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="font-semibold">
              2. {gradeLabel}

              <select
                disabled={disabled || !selectedSubject}
                className={control}
                value={tartili ? String(selectedGrade) : selectedRoom || String(classrooms.find(room => Number(room.grade) === selectedGrade)?.id ?? '')}
                onChange={event => {
                  if (tartili) handleGradeChange(Number(event.target.value));
                  else { const room = classrooms.find(item => String(item.id) === event.target.value); if (room) { setSelectedRoom(String(room.id)); handleGradeChange(Number(room.grade)); } }
                }}
              >
                {tartili ? gradeOptions.map(grade => <option key={grade} value={grade}>{formatGrade(grade, true)}</option>) : <><option value="" disabled>Pilih kelas</option>{classrooms.map(room => <option key={room.id} value={room.id}>{room.name}</option>)}</>}
              </select>
            </label>

            <label className="font-semibold">
              3. Semester

              <select
                disabled={disabled || !selectedSubject}
                className={control}
                value={selectedSemester}
                onChange={event =>
                  handleSemesterChange(Number(event.target.value))
                }
              >
                <option value={1}>Ganjil</option>
                <option value={2}>Genap</option>
              </select>
            </label>
          </div>

          {tartili && (
            <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <strong>Ketentuan materi Tartili:</strong>
              <div className="mt-1">
                Jilid 1–6, Jilid 7 (Gharib), dan Jilid 8 (Tahsin).
               
              </div>
            </div>
          )}
        </section>

        {/* NOTIFIKASI */}

        {message && (
          <div
            role="status"
            className={`border bg-white p-4 ${
              messageType === 'error'
                ? 'border-red-300 text-red-700'
                : 'border-emerald-300 text-emerald-800'
            }`}
          >
            {message}
          </div>
        )}

        {/* LOADING */}

        {loadingData ? (
          <div className="flex items-center gap-2 border bg-white p-5 text-slate-600">
            <Loader2 size={18} className="animate-spin" />
            Memuat materi pembelajaran...
          </div>
        ) : !selectedSubject ? (
          <section className="border bg-white p-6 text-center text-slate-600">
            Pilih mata pelajaran untuk melihat daftar materinya.
          </section>
        ) : (
          <>
            {/* DAFTAR MATERI */}

            <section className="space-y-4">
              <div>
                <h2 className="text-xl font-semibold">
                  {selectedSubject.name} — {selectedGradeLabel}
                </h2>

                <p className="mt-1 text-sm text-[#646970]">
                  Semester {selectedSemester === 1 ? 'Ganjil' : 'Genap'}
                  {' • '}
                  {currentSubjectCPs.length} capaian pembelajaran
                  {' • '}
                  {currentSubjectCPs.reduce(
                    (count, cp) => count + (cp.tps?.length ?? 0),
                    0
                  )}{' '}
                  {tahfidz ? 'target surah' : 'tujuan pembelajaran'}
                </p>
              </div>

              {currentSubjectCPs.length === 0 && (
                <div className="border bg-white p-5 text-sm text-slate-600">
                  Belum ada materi untuk pilihan ini.{' '}
                  {tahfidz
                    ? 'Buka Pengaturan Materi di bawah, lalu klik Siapkan Target Hafalan.'
                    : 'Tambahkan capaian dan tujuan pembelajaran melalui Pengaturan Materi di bawah.'}
                </div>
              )}

              {currentSubjectCPs.map((cp, index) => (
                <article
                  key={cp.id}
                  className="border border-[#c3c4c7] bg-white p-5"
                >
                  <h3 className="font-semibold">
                    {tahfidz
                      ? selectedGrade === 6
                        ? 'Target Murajaah'
                        : 'Target Hafalan'
                      : `Materi ${index + 1}`}
                  </h3>

                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm text-[#2271b1]">
                      Lihat capaian pembelajaran (CP)
                    </summary>

                    <p className="mt-2 whitespace-pre-wrap leading-relaxed">
                      {cp.description}
                    </p>

                    <p className="mt-1 text-sm text-[#646970]">
                      {cp.code}
                      {tartili && (
                        <>
                          {' • '}
                          {getCPDisplayLabel(cp, true)}
                        </>
                      )}
                    </p>
                  </details>

                  <h4 className="mb-2 mt-4 font-semibold">
                    {tahfidz
                      ? 'Daftar surah yang dinilai'
                      : 'Tujuan pembelajaran yang dinilai'}
                  </h4>

                  {cp.tps?.length ? (
                    <ol className="divide-y border-t">
                      {cp.tps.map((tp, tpIndex) => (
                        <li
                          key={tp.id}
                          className="flex gap-3 py-3"
                        >
                          <span className="w-7 shrink-0 text-[#646970]">
                            {tpIndex + 1}.
                          </span>

                          <span className="whitespace-pre-wrap leading-relaxed">
                            {tp.description}
                          </span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-sm text-[#646970]">
                      Tujuan pembelajaran belum ditambahkan.
                    </p>
                  )}
                </article>
              ))}
            </section>

            {/* AREA PENGELOLAAN */}

            <details className="group overflow-hidden rounded-xl border-2 border-amber-300 bg-amber-50 shadow-sm">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 bg-amber-100 px-5 py-4 transition hover:bg-amber-200/80 [&::-webkit-details-marker]:hidden">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-white shadow-sm">
                    <Layers3 size={21} />
                  </span>

                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-amber-950 sm:text-base">
                      Pengaturan Materi — Tambah, Edit, atau Hapus CP/TP
                    </span>

                    <span className="mt-1 block text-xs font-normal leading-relaxed text-amber-800">
                      Area khusus untuk mengelola Capaian Pembelajaran dan Tujuan Pembelajaran.
                    </span>
                  </span>
                </span>

                <span className="flex shrink-0 items-center gap-2">
                  <span className="hidden rounded-full border border-amber-400 bg-white/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-800 sm:inline-flex">
                    Pengelolaan Materi
                  </span>

                  <ChevronDown
                    size={19}
                    className="text-amber-800 transition-transform group-open:rotate-180"
                  />
                </span>
              </summary>

              <div className="space-y-5 border-t border-amber-300 bg-amber-50/70 p-4 sm:p-5">

                {/* INFORMASI */}

                <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-white p-3.5">
                  <Info
                    className="mt-0.5 shrink-0 text-amber-600"
                    size={18}
                  />

                  <div>
                    <p className="text-sm font-semibold text-amber-950">
                      Perhatian: Pengaturan ini mengubah materi penilaian.
                    </p>

                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Gunakan bagian ini untuk menambah, mengedit, atau menghapus CP dan TP.
                      Jika terdapat kesalahan penulisan, gunakan tombol Edit tanpa harus
                      menghapus data. Untuk memasukkan nilai siswa, silakan kembali ke
                      halaman <strong>Input Asesmen</strong>.
                    </p>
                  </div>
                </div>

                {/* TARGET TAHFIDZ */}

                {tahfidz && (
                  <section className="space-y-3 rounded-lg border border-violet-200 bg-violet-50 p-4">
                    <div className="flex items-center gap-2">
                      <Sparkles size={18} className="text-violet-700" />

                      <h3 className="font-semibold text-violet-950">
                        Target Hafalan Sekolah
                      </h3>
                    </div>

                    <p className="text-sm leading-relaxed text-violet-900">
                      Kelas 1–3: Juz 30 mulai An-Naba’. Kelas 4–5: Juz 29.
                      Kelas 6: murajaah kedua juz.
                    </p>

                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => void prepareTahfidzTargets()}
                      className="inline-flex items-center gap-2 rounded-md bg-violet-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {preparingTahfidz && (
                        <Loader2 size={16} className="animate-spin" />
                      )}

                      {preparingTahfidz
                        ? 'Menyiapkan...'
                        : 'Siapkan Target Hafalan Kelas 1–6'}
                    </button>

                    {targetMessage && (
                      <p
                        role="status"
                        className="rounded-md bg-white p-3 text-sm text-violet-900"
                      >
                        {targetMessage}
                      </p>
                    )}
                  </section>
                )}

                {/* FORM TAMBAH CP */}

                <form
                  onSubmit={handleSaveCP}
                  className="space-y-3 rounded-lg border-2 border-sky-300 bg-sky-50 p-4 shadow-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-md bg-sky-600 text-white">
                      <Plus size={18} />
                    </span>

                    <div>
                      <h3 className="font-bold text-sky-950">
                        TAMBAH CAPAIAN PEMBELAJARAN (CP)
                      </h3>

                      <p className="text-xs text-sky-800">
                        Bagian biru khusus untuk membuat CP.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-md border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-sky-900">
                    {selectedSubject.name} • {selectedGradeLabel} • Semester{' '}
                    {selectedSemester === 1 ? 'Ganjil' : 'Genap'}
                  </div>

                  <textarea
                    aria-label="Deskripsi CP"
                    required
                    maxLength={5000}
                    disabled={disabled}
                    rows={3}
                    value={cpDesc}
                    onChange={event => setCpDesc(event.target.value)}
                    className="w-full rounded-md border border-sky-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:opacity-50"
                    placeholder="Tuliskan Capaian Pembelajaran (CP)"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-sky-800">
                      {cpDesc.length}/5000 karakter
                    </span>

                    <button
                      type="submit"
                      disabled={disabled || !cpDesc.trim()}
                      className="inline-flex items-center gap-2 rounded-md bg-sky-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {loading ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <Save size={16} />
                      )}
                      Simpan CP
                    </button>
                  </div>
                </form>

                {/* DAFTAR CP DAN TP */}

                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-slate-800">
                        Kelola CP dan TP yang sudah dibuat
                      </h3>

                      <p className="mt-1 text-xs text-slate-500">
                        Gunakan tombol Edit untuk memperbaiki data tanpa menghapusnya.
                      </p>
                    </div>

                    <span className="rounded-full bg-amber-200 px-2.5 py-1 text-xs font-semibold text-amber-900">
                      {currentSubjectCPs.length} CP
                    </span>
                  </div>

                  {currentSubjectCPs.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-amber-300 bg-white px-4 py-6 text-center">
                      <BookOpen
                        size={24}
                        className="mx-auto mb-2 text-amber-500"
                      />

                      <p className="text-sm font-semibold text-slate-700">
                        Belum ada CP untuk pilihan ini.
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        Tambahkan CP melalui formulir berwarna biru di atas.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {currentSubjectCPs.map((cp, cpIndex) => (
                        <article
                          key={cp.id}
                          className="overflow-hidden rounded-lg border-2 border-sky-200 bg-white shadow-sm"
                        >
                          {/* HEADER CP */}

                          <div className="flex items-start justify-between gap-3 bg-sky-100 px-4 py-3">
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-sky-950">
                                CAPAIAN PEMBELAJARAN (CP) {cpIndex + 1}
                              </p>

                              <p className="mt-0.5 text-xs font-medium text-sky-800">
                                {cp.code}
                              </p>

                              {tartili && (
                                <p className="mt-1 text-xs font-semibold text-sky-900">
                                  {getCPDisplayLabel(cp, true)}
                                </p>
                              )}
                            </div>

                            <span className="shrink-0 rounded-full bg-sky-700 px-2.5 py-1 text-[10px] font-bold text-white">
                              CP
                            </span>
                          </div>

                          <div className="space-y-3 p-4">

                            {/* EDIT CP */}

                            {editingCPId === cp.id ? (
                              <div className="space-y-3 rounded-md border-2 border-sky-300 bg-sky-50 p-3">
                                <div className="flex items-center justify-between gap-2">
                                  <h4 className="flex items-center gap-2 text-sm font-bold text-sky-950">
                                    <Pencil size={15} />
                                    Edit Capaian Pembelajaran
                                  </h4>

                                  <button
                                    type="button"
                                    onClick={handleCancelEdit}
                                    disabled={disabled}
                                    className="rounded p-1 text-slate-500 hover:bg-white hover:text-red-600"
                                    aria-label="Tutup edit CP"
                                  >
                                    <X size={18} />
                                  </button>
                                </div>

                                <textarea
                                  aria-label="Edit deskripsi CP"
                                  rows={4}
                                  maxLength={5000}
                                  disabled={disabled}
                                  value={editCPDesc}
                                  onChange={event =>
                                    setEditCPDesc(event.target.value)
                                  }
                                  className="w-full rounded-md border border-sky-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:opacity-50"
                                />

                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-xs text-sky-800">
                                    {editCPDesc.length}/5000 karakter
                                  </span>

                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      disabled={disabled}
                                      onClick={handleCancelEdit}
                                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                                    >
                                      <X size={14} />
                                      Batal
                                    </button>

                                    <button
                                      type="button"
                                      disabled={disabled || !editCPDesc.trim()}
                                      onClick={() =>
                                        void handleUpdate(
                                          cp.id,
                                          'CP',
                                          editCPDesc
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-md bg-sky-700 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                      {loading ? (
                                        <Loader2
                                          size={14}
                                          className="animate-spin"
                                        />
                                      ) : (
                                        <Save size={14} />
                                      )}
                                      Simpan Perubahan
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <>
                                <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                                  {cp.description}
                                </p>

                                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sky-100 pt-3">
                                  <span className="text-xs text-slate-500">
                                    {cp.tps?.length ?? 0}{' '}
                                    {tahfidz ? 'target surah' : 'TP'}
                                  </span>

                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      disabled={disabled}
                                      onClick={() => handleStartEditCP(cp)}
                                      className="inline-flex items-center gap-1.5 rounded-md border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
                                    >
                                      <Pencil size={14} />
                                      Edit CP
                                    </button>

                                    <button
                                      type="button"
                                      disabled={disabled}
                                      onClick={() =>
                                        void handleDelete(cp.id, 'CP')
                                      }
                                      className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                                    >
                                      <Trash2 size={14} />
                                      Hapus CP
                                    </button>
                                  </div>
                                </div>
                              </>
                            )}

                            {/* AREA TP */}

                            <div className="overflow-hidden rounded-md border-2 border-emerald-200">
                              <div className="flex items-center justify-between gap-2 bg-emerald-100 px-3 py-2.5">
                                <div>
                                  <h4 className="text-xs font-bold uppercase tracking-wide text-emerald-950">
                                    {tahfidz
                                      ? 'Tujuan Pembelajaran (TP) — Target Surah'
                                      : 'Tujuan Pembelajaran (TP)'}
                                  </h4>

                                  <p className="mt-0.5 text-[11px] text-emerald-800">
                                    Bagian hijau khusus untuk mengelola TP.
                                  </p>
                                </div>

                                <span className="rounded-full bg-emerald-700 px-2.5 py-1 text-[10px] font-bold text-white">
                                  TP
                                </span>
                              </div>

                              <div className="space-y-3 bg-emerald-50/50 p-3">
                                {cp.tps?.length ? (
                                  <ul className="divide-y divide-emerald-200">
                                    {cp.tps.map((tp, tpIndex) => (
                                      <li
                                        key={tp.id}
                                        className="py-3 first:pt-0 last:pb-0"
                                      >
                                        {editingTPId === tp.id ? (
                                          <div className="space-y-3 rounded-md border border-emerald-300 bg-white p-3">
                                            <div className="flex items-center justify-between gap-2">
                                              <h5 className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                                                <Pencil size={14} />
                                                Edit Tujuan Pembelajaran
                                              </h5>

                                              <button
                                                type="button"
                                                onClick={handleCancelEdit}
                                                disabled={disabled}
                                                className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-600"
                                                aria-label="Tutup edit TP"
                                              >
                                                <X size={17} />
                                              </button>
                                            </div>

                                            <textarea
                                              aria-label="Edit deskripsi TP"
                                              rows={3}
                                              maxLength={2000}
                                              disabled={disabled}
                                              value={editTPDesc}
                                              onChange={event =>
                                                setEditTPDesc(event.target.value)
                                              }
                                              className="w-full rounded-md border border-emerald-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:opacity-50"
                                            />

                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                              <span className="text-xs text-emerald-800">
                                                {editTPDesc.length}/2000 karakter
                                              </span>

                                              <div className="flex gap-2">
                                                <button
                                                  type="button"
                                                  disabled={disabled}
                                                  onClick={handleCancelEdit}
                                                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                                                >
                                                  <X size={13} />
                                                  Batal
                                                </button>

                                                <button
                                                  type="button"
                                                  disabled={disabled || !editTPDesc.trim()}
                                                  onClick={() =>
                                                    void handleUpdate(
                                                      tp.id,
                                                      'TP',
                                                      editTPDesc
                                                    )
                                                  }
                                                  className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                                                >
                                                  {loading ? (
                                                    <Loader2
                                                      size={13}
                                                      className="animate-spin"
                                                    />
                                                  ) : (
                                                    <Save size={13} />
                                                  )}
                                                  Simpan Perubahan
                                                </button>
                                              </div>
                                            </div>
                                          </div>
                                        ) : (
                                          <div className="flex items-start justify-between gap-3">
                                            <div className="flex min-w-0 gap-2 text-sm leading-relaxed text-slate-700">
                                              <span className="shrink-0 font-semibold text-emerald-700">
                                                {tpIndex + 1}.
                                              </span>

                                              <div className="min-w-0">
                                                <p className="whitespace-pre-wrap">
                                                  {tp.description}
                                                </p>

                                                <p className="mt-1 text-[10px] text-slate-400">
                                                  {tp.code}
                                                </p>
                                              </div>
                                            </div>

                                            <div className="flex shrink-0 items-center gap-1">
                                              <button
                                                type="button"
                                                disabled={disabled}
                                                onClick={() =>
                                                  handleStartEditTP(tp)
                                                }
                                                title="Edit TP"
                                                className="rounded-md border border-emerald-200 bg-white p-2 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                                              >
                                                <Pencil size={14} />
                                              </button>

                                              <button
                                                type="button"
                                                disabled={disabled}
                                                onClick={() =>
                                                  void handleDelete(tp.id, 'TP')
                                                }
                                                title="Hapus TP"
                                                className="rounded-md border border-red-200 bg-white p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
                                              >
                                                <Trash2 size={14} />
                                              </button>
                                            </div>
                                          </div>
                                        )}
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="py-2 text-xs text-slate-500">
                                    Belum ada TP. Tambahkan tujuan pembelajaran di bawah.
                                  </p>
                                )}

                                {/* TOMBOL TAMBAH TP */}

                                {activeCpIdForTp !== cp.id && (
                                  <button
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => {
                                      setActiveCpIdForTp(cp.id);
                                      setTpDesc('');
                                      resetEditForms();
                                    }}
                                    className="inline-flex items-center gap-2 rounded-md border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                                  >
                                    <Plus size={15} />
                                    Tambah{' '}
                                    {tahfidz
                                      ? 'Target Surah (TP)'
                                      : 'Tujuan Pembelajaran (TP)'}
                                  </button>
                                )}

                                {/* FORM TAMBAH TP */}

                                {activeCpIdForTp === cp.id && (
                                  <form
                                    onSubmit={event => {
                                      event.preventDefault();
                                      void handleSaveTP(cp.id);
                                    }}
                                    className="space-y-3 rounded-md border border-emerald-300 bg-white p-3"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <h4 className="flex items-center gap-2 text-sm font-bold text-emerald-950">
                                        <Plus size={15} />
                                        Form Tambah{' '}
                                        {tahfidz
                                          ? 'Target Surah'
                                          : 'Tujuan Pembelajaran'}
                                      </h4>

                                      <button
                                        type="button"
                                        disabled={disabled}
                                        onClick={() => {
                                          setActiveCpIdForTp(null);
                                          setTpDesc('');
                                        }}
                                        className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-600"
                                        aria-label="Tutup form tambah TP"
                                      >
                                        <X size={17} />
                                      </button>
                                    </div>

                                    <textarea
                                      aria-label="Deskripsi TP"
                                      required
                                      maxLength={2000}
                                      disabled={disabled}
                                      rows={3}
                                      className="w-full rounded-md border border-emerald-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:opacity-50"
                                      value={tpDesc}
                                      onChange={event =>
                                        setTpDesc(event.target.value)
                                      }
                                      placeholder="Tuliskan Tujuan Pembelajaran (TP)"
                                    />

                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-xs text-emerald-800">
                                        {tpDesc.length}/2000 karakter
                                      </span>

                                      <div className="flex gap-2">
                                        <button
                                          type="button"
                                          disabled={disabled}
                                          onClick={() => {
                                            setActiveCpIdForTp(null);
                                            setTpDesc('');
                                          }}
                                          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                        >
                                          Batal
                                        </button>

                                        <button
                                          type="submit"
                                          disabled={disabled || !tpDesc.trim()}
                                          className="inline-flex items-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                          {loading ? (
                                            <Loader2
                                              size={14}
                                              className="animate-spin"
                                            />
                                          ) : (
                                            <Save size={14} />
                                          )}
                                          Simpan TP
                                        </button>
                                      </div>
                                    </div>
                                  </form>
                                )}
                              </div>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </details>
          </>
        )}
      </div>
    </main>
  );
}
