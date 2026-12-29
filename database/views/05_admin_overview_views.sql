-- ============================================================================
-- DonorCircle – Admin Overview KPI Views (MySQL 8)
-- Provides live database-driven platform statistics and pending approval queues.
-- ============================================================================

USE donorcircle_db;

CREATE OR REPLACE VIEW vw_admin_platform_kpis AS
SELECT
  (SELECT COUNT(*) FROM users WHERE role = 'DONOR' AND account_status = 'ACTIVE') AS active_donors,
  (SELECT COUNT(*) FROM organizer_profiles WHERE verification_status = 'APPROVED') AS approved_organizers,
  (SELECT COUNT(*) FROM organizer_profiles WHERE verification_status = 'PENDING') AS pending_organizers,
  (SELECT COUNT(*) FROM donation_camps WHERE status = 'APPROVED') AS approved_camps,
  (SELECT COUNT(*) FROM donation_camps WHERE status = 'PENDING_APPROVAL') AS pending_camps,
  (SELECT COUNT(*) FROM donation_records WHERE completion_status = 'COMPLETED') AS completed_donations,
  (SELECT COUNT(*) FROM emergency_blood_requests WHERE status = 'APPROVED') AS active_emergency_requests,
  (SELECT COUNT(*) FROM emergency_blood_requests WHERE status = 'PENDING_VERIFICATION') AS pending_emergency_requests,
  (SELECT COUNT(*) FROM complaints WHERE status IN ('OPEN', 'IN_PROGRESS')) AS open_complaints;

CREATE OR REPLACE VIEW vw_admin_pending_queues AS
SELECT 'ORGANIZER' AS queue_type, op.id AS item_id, op.organization_name AS label, op.city, op.created_at
FROM organizer_profiles op
WHERE op.verification_status = 'PENDING'
UNION ALL
SELECT 'CAMP' AS queue_type, dc.id AS item_id, dc.title AS label, dc.city, dc.created_at
FROM donation_camps dc
WHERE dc.status = 'PENDING_APPROVAL'
UNION ALL
SELECT 'EMERGENCY' AS queue_type, ebr.id AS item_id,
       CONCAT(ebr.required_blood_group, ' – ', ebr.organization_name) AS label,
       ebr.city, ebr.created_at
FROM emergency_blood_requests ebr
WHERE ebr.status = 'PENDING_VERIFICATION'
UNION ALL
SELECT 'COMPLAINT' AS queue_type, c.id AS item_id, c.subject AS label, c.category AS city, c.created_at
FROM complaints c
WHERE c.status IN ('OPEN', 'IN_PROGRESS');
