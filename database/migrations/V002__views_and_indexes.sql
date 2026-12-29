-- ============================================================================
-- Migration V002: Supplemental Indexes, Constraints & Reporting Views Log
-- DonorCircle MySQL 8 Database
-- Apply after:
--   1. database/indexes/01_lookup_indexes.sql
--   2. database/indexes/02_reporting_indexes.sql
--   3. database/constraints/01_check_constraints.sql
--   4. database/views/01_public_camp_summary.sql .. 05_admin_overview_views.sql
-- ============================================================================

USE donorcircle_db;

INSERT IGNORE INTO schema_migrations (version, description)
VALUES (
  'V002',
  'Applied lookup/reporting indexes, CHECK constraints, and dashboard views'
);

SELECT version, description, applied_at
FROM schema_migrations
ORDER BY version;
