-- ============================================================================
-- DonorCircle – Organizer Dashboard Views (MySQL 8)
-- Aggregates per-camp capacity, attendance, and verified donation completions.
-- Always scope queries by organizer_id = <authenticated_user_id>.
-- ============================================================================

USE donorcircle_db;

CREATE OR REPLACE VIEW vw_organizer_camp_metrics AS
SELECT
  dc.id AS camp_id,
  dc.organizer_id,
  dc.title,
  dc.city,
  dc.camp_date,
  dc.status,
  dc.max_capacity,
  COUNT(DISTINCT cr.id) AS total_registrations,
  COUNT(DISTINCT CASE WHEN cr.status = 'PENDING' THEN cr.id END) AS pending_registrations,
  COUNT(DISTINCT CASE WHEN cr.status IN ('APPROVED', 'COMPLETED') THEN cr.id END) AS approved_registrations,
  COUNT(DISTINCT CASE WHEN cr.attendance_marked = 1 THEN cr.id END) AS attended_count,
  COUNT(DISTINCT CASE WHEN dr.completion_status = 'COMPLETED' THEN dr.id END) AS completed_donations,
  COUNT(DISTINCT CASE WHEN dr.completion_status = 'DEFERRED' THEN dr.id END) AS deferred_donations,
  ROUND(
    (COUNT(DISTINCT CASE WHEN cr.status IN ('APPROVED', 'COMPLETED') THEN cr.id END) * 100.0)
    / NULLIF(dc.max_capacity, 0),
    1
  ) AS occupancy_percent
FROM donation_camps dc
LEFT JOIN camp_registrations cr ON cr.camp_id = dc.id
LEFT JOIN donation_records dr ON dr.camp_id = dc.id
GROUP BY
  dc.id, dc.organizer_id, dc.title, dc.city, dc.camp_date, dc.status, dc.max_capacity;
