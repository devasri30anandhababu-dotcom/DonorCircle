-- ============================================================================
-- DonorCircle – Public Verified Emergency Requests View (MySQL 8)
-- Shows only admin-approved, non-expired urgent blood requests (no donor PII).
-- ============================================================================

USE donorcircle_db;

CREATE OR REPLACE VIEW vw_public_emergency_requests AS
SELECT
  ebr.id,
  ebr.organization_name,
  ebr.required_blood_group,
  ebr.units_needed,
  ebr.city,
  ebr.required_date,
  ebr.urgency,
  ebr.contact_instructions,
  ebr.verified_at,
  COUNT(CASE WHEN er.status IN ('VOLUNTEERED', 'ACKNOWLEDGED') THEN 1 END) AS volunteer_count
FROM emergency_blood_requests ebr
LEFT JOIN emergency_responses er
  ON er.request_id = ebr.id
WHERE ebr.status = 'APPROVED'
  AND ebr.required_date >= CURDATE()
GROUP BY
  ebr.id, ebr.organization_name, ebr.required_blood_group,
  ebr.units_needed, ebr.city, ebr.required_date, ebr.urgency,
  ebr.contact_instructions, ebr.verified_at;
