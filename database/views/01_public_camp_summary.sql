-- ============================================================================
-- DonorCircle – Public Camp Summary View (MySQL 8)
-- Exposes only approved camps & aggregate seat counts — ZERO donor PII.
-- ============================================================================

USE donorcircle_db;

CREATE OR REPLACE VIEW vw_public_camp_summary AS
SELECT
  dc.id,
  dc.title,
  dc.description,
  dc.camp_date,
  dc.start_time,
  dc.end_time,
  dc.venue_name,
  dc.full_address,
  dc.city,
  dc.max_capacity,
  dc.required_blood_groups,
  dc.contact_info,
  dc.donor_instructions,
  op.organization_name,
  op.organization_type,
  COUNT(CASE WHEN cr.status IN ('PENDING', 'APPROVED', 'COMPLETED') THEN 1 END) AS active_registrations,
  GREATEST(
    dc.max_capacity - COUNT(CASE WHEN cr.status IN ('PENDING', 'APPROVED', 'COMPLETED') THEN 1 END),
    0
  ) AS remaining_slots
FROM donation_camps dc
JOIN organizer_profiles op
  ON op.user_id = dc.organizer_id
 AND op.verification_status = 'APPROVED'
LEFT JOIN camp_registrations cr
  ON cr.camp_id = dc.id
WHERE dc.status = 'APPROVED'
  AND dc.camp_date >= CURDATE()
GROUP BY
  dc.id, dc.title, dc.description, dc.camp_date, dc.start_time, dc.end_time,
  dc.venue_name, dc.full_address, dc.city, dc.max_capacity,
  dc.required_blood_groups, dc.contact_info, dc.donor_instructions,
  op.organization_name, op.organization_type;
