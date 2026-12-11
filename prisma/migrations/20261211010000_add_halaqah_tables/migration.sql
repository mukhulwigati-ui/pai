-- Preserve existing halaqah data on installations previously updated outside migrations.
BEGIN;
CREATE TABLE IF NOT EXISTS "Halaqah" (
  "id" SERIAL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "jilid" INTEGER NOT NULL,
  "academicYear" TEXT NOT NULL,
  "semester" INTEGER NOT NULL,
  "teacherId" INTEGER REFERENCES "Teacher"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "active" BOOLEAN NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX IF NOT EXISTS "Halaqah_name_academicYear_semester_key" ON "Halaqah"("name","academicYear","semester");
CREATE TABLE IF NOT EXISTS "HalaqahMember" (
  "id" SERIAL PRIMARY KEY,
  "halaqahId" INTEGER NOT NULL REFERENCES "Halaqah"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "studentId" INTEGER NOT NULL REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "leftAt" TIMESTAMP(3)
);
CREATE INDEX IF NOT EXISTS "HalaqahMember_studentId_leftAt_idx" ON "HalaqahMember"("studentId","leftAt");
CREATE INDEX IF NOT EXISTS "HalaqahMember_halaqahId_leftAt_idx" ON "HalaqahMember"("halaqahId","leftAt");
CREATE TABLE IF NOT EXISTS "_CPToHalaqah" (
  "A" INTEGER NOT NULL REFERENCES "CP"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "B" INTEGER NOT NULL REFERENCES "Halaqah"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "_CPToHalaqah_AB_pkey" PRIMARY KEY ("A","B")
);
CREATE INDEX IF NOT EXISTS "_CPToHalaqah_B_index" ON "_CPToHalaqah"("B");
COMMIT;
