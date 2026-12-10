-- Keep legacy STS/SAS rows untouched; their subject and period are unknown.
-- New rows are scoped to subject and academic period.
ALTER TABLE "Assessment"
  ADD COLUMN "subjectId" INTEGER,
  ADD COLUMN "academicYear" TEXT,
  ADD COLUMN "semester" INTEGER;

ALTER TABLE "Assessment"
  ADD CONSTRAINT "Assessment_subjectId_fkey"
  FOREIGN KEY ("subjectId") REFERENCES "Subject"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "Assessment_studentId_subjectId_academicYear_semester_type_idx"
  ON "Assessment"("studentId", "subjectId", "academicYear", "semester", "type");

-- PostgreSQL treats NULL values as distinct; use a partial unique index for
-- non-TP STS/SAS scores to prevent duplicates on simultaneous save requests.
CREATE UNIQUE INDEX "Assessment_special_assessment_unique"
  ON "Assessment"("studentId", "subjectId", "academicYear", "semester", "type")
  WHERE "tpId" IS NULL AND "subjectId" IS NOT NULL
    AND "academicYear" IS NOT NULL AND "semester" IS NOT NULL
    AND "type" IN ('STS_ORAL', 'STS_WRITTEN', 'SAS_ORAL', 'SAS_WRITTEN');
