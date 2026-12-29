-- ============================================================================
-- DonorCircle – Reporting & Analytics Indexes (MySQL 8)
-- Optimizes Admin and Organizer dashboard aggregation queries.
-- Run after database/schema.sql.
-- ============================================================================

USE donorcircle_db;

-- Monthly verified donation count aggregations
CREATE INDEX idx_record_status_date
  ON donation_records (completion_status, donation_date);

-- Organizer dashboard completion totals per camp
CREATE INDEX idx_record_camp_status
  ON donation_records (camp_id, completion_status);

-- Emergency request queue sorted by urgency and required date
CREATE INDEX idx_emg_status_urgency_date
  ON emergency_blood_requests (status, urgency, required_date);

-- Support ticket resolution SLA reporting by category & status
CREATE INDEX idx_complaints_category_status
  ON complaints (category, status, created_at);

-- Audit trail lookups scoped to a specific entity
CREATE INDEX idx_act_entity_lookup
  ON activity_history (entity_type, entity_id, created_at);
