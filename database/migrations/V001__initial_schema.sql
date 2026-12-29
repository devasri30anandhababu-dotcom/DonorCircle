-- ============================================================================
-- Migration V001: Initial Baseline Schema Verification
-- DonorCircle MySQL 8 Database
-- Run database/schema.sql before applying subsequent versioned migrations.
-- ============================================================================

USE donorcircle_db;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(32) PRIMARY KEY,
  description VARCHAR(200) NOT NULL,
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO schema_migrations (version, description)
VALUES ('V001', 'Initial 11-table DonorCircle MySQL 8 schema baseline');
