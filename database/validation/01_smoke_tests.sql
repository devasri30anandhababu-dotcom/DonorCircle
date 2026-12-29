-- ============================================================================
-- DonorCircle – Post-Import Database Smoke Tests (MySQL 8)
-- Verifies expected tables, views, procedures, triggers & row counts exist.
-- ============================================================================

USE donorcircle_db;

-- 1. Expect 11 base tables
SELECT COUNT(*) AS base_table_count
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'donorcircle_db'
  AND TABLE_TYPE = 'BASE TABLE';

-- 2. List all base tables and engine types
SELECT TABLE_NAME, ENGINE, TABLE_COLLATION
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'donorcircle_db'
  AND TABLE_TYPE = 'BASE TABLE'
ORDER BY TABLE_NAME;

-- 3. List all installed views
SELECT TABLE_NAME AS view_name
FROM information_schema.VIEWS
WHERE TABLE_SCHEMA = 'donorcircle_db'
ORDER BY TABLE_NAME;

-- 4. List all stored procedures
SELECT ROUTINE_NAME, ROUTINE_TYPE
FROM information_schema.ROUTINES
WHERE ROUTINE_SCHEMA = 'donorcircle_db'
ORDER BY ROUTINE_TYPE, ROUTINE_NAME;

-- 5. List all triggers
SELECT TRIGGER_NAME, EVENT_MANIPULATION, EVENT_OBJECT_TABLE
FROM information_schema.TRIGGERS
WHERE TRIGGER_SCHEMA = 'donorcircle_db'
ORDER BY EVENT_OBJECT_TABLE, TRIGGER_NAME;
