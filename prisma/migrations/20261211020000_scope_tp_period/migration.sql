BEGIN;
CREATE UNIQUE INDEX "Assessment_studentId_tpId_type_academicYear_semester_key"
ON "Assessment" ("studentId", "tpId", "type", "academicYear", "semester");
CREATE UNIQUE INDEX "Assessment_legacy_tp_key"
ON "Assessment" ("studentId", "tpId", "type")
WHERE "tpId" IS NOT NULL AND ("academicYear" IS NULL OR "semester" IS NULL);
DROP INDEX "Assessment_studentId_tpId_type_key";
COMMIT;
