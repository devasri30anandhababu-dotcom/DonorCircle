-- ============================================================================
-- DonorCircle – Uniqueness & Duplicate Guard Verification Queries (MySQL 8)
-- Confirms key unique indexes exist and detects any legacy duplicates.
-- ============================================================================

USE donorcircle_db;

-- 1. Inspect all UNIQUE indexes in donorcircle_db
SELECT
  TABLE_NAME,
  INDEX_NAME,
  GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX SEPARATOR ', ') AS indexed_columns
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = 'donorcircle_db'
  AND NON_UNIQUE = 0
GROUP BY TABLE_NAME, INDEX_NAME
ORDER BY TABLE_NAME, INDEX_NAME;

-- 2. Ensure single ADMIN account invariant holds
SELECT COUNT(*) AS admin_count
FROM users
WHERE role = 'ADMIN';

-- 3. Check for duplicate registrations per camp & donor (should return 0 rows)
SELECT camp_id, donor_id, COUNT(*) AS duplicate_count
FROM camp_registrations
GROUP BY camp_id, donor_id
HAVING COUNT(*) > 1;

-- 4. Check for duplicate emergency responses per request & donor (should return 0 rows)
SELECT request_id, donor_id, COUNT(*) AS duplicate_count
FROM emergency_responses
GROUP BY request_id, donor_id
HAVING COUNT(*) > 1;
