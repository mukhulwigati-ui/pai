-- Run against the intended database/schema only, after verifying search_path.
-- Read-only inventory; no historical period is inferred or assigned.
BEGIN TRANSACTION READ ONLY;
SELECT current_database() AS database_name, current_schema() AS schema_name;
SELECT 'Assessment' AS source, "academicYear", semester, count(*) AS records
FROM "Assessment" GROUP BY "academicYear", semester
UNION ALL
SELECT 'Personality', "academicYear", semester, count(*) FROM "Personality" GROUP BY "academicYear", semester
UNION ALL
SELECT 'HomeroomNote', "academicYear", semester, count(*) FROM "HomeroomNote" GROUP BY "academicYear", semester
ORDER BY source, "academicYear", semester;
SELECT a.id, a."studentId", a."tpId", a."subjectId", a.type, a."academicYear", a.semester,
       cp.semester AS curriculum_semester
FROM "Assessment" a LEFT JOIN "TP" t ON t.id = a."tpId"
LEFT JOIN "CP" cp ON cp.id = t."cpId"
WHERE a."academicYear" IS NULL OR a.semester IS NULL
ORDER BY a.id;
SELECT id, "studentId", "className", "academicYear", semester FROM "Personality"
WHERE "academicYear" IS NULL OR semester IS NULL ORDER BY id;
SELECT id, "studentId", "className", "academicYear", semester, "updatedAt" FROM "HomeroomNote"
WHERE "academicYear" IS NULL OR semester IS NULL ORDER BY id;
ROLLBACK;
