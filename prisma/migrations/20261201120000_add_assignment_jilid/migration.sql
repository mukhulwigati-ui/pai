
-- Mengizinkan penugasan tanpa kelas sekolah
ALTER TABLE "Assignment"
ALTER COLUMN "className" DROP NOT NULL;

-- Menambahkan kolom jilid untuk penugasan Tartili
ALTER TABLE "Assignment"
ADD COLUMN "jilid" INTEGER;

-- Mencegah penugasan jilid yang sama untuk guru,
-- mata pelajaran, dan tahun ajaran yang sama
CREATE UNIQUE INDEX
"Assignment_teacherId_subjectId_jilid_academicYear_key"
ON "Assignment"("teacherId", "subjectId", "jilid", "academicYear");

-- Mempercepat pencarian berdasarkan jilid
CREATE INDEX "Assignment_jilid_idx"
ON "Assignment"("jilid");
