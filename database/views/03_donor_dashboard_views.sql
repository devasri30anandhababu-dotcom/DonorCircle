-- ============================================================================
-- DonorCircle – Donor Dashboard Views (MySQL 8)
-- Supports donor registration tracking and medically verified donation history.
-- Always filter by donor_id = <authenticated_user_id> in the API layer.
-- ============================================================================

USE donorcircle_db;

CREATE OR REPLACE VIEW vw_donor_registrations AS
SELECT
  cr.id AS registration_id,
  cr.donor_id,
  cr.registration_code,
  cr.status AS registration_status,
  cr.attendance_marked,
  cr.rejection_reason,
  cr.donor_notes,
  cr.created_at AS registered_at,
  dc.id AS camp_id,
  dc.title AS camp_title,
  dc.camp_date,
  dc.start_time,
  dc.end_time,
  dc.venue_name,
  dc.city,
  dc.status AS camp_status,
  op.organization_name
FROM camp_registrations cr
JOIN donation_camps dc ON dc.id = cr.camp_id
JOIN organizer_profiles op ON op.user_id = dc.organizer_id;

CREATE OR REPLACE VIEW vw_donor_verified_history AS
SELECT
  dr.id AS record_id,
  dr.donor_id,
  dr.registration_id,
  dr.camp_id,
  dc.title AS camp_title,
  dc.city,
  op.organization_name,
  dr.donation_date,
  dr.screening_outcome,
  dr.completion_status,
  dr.medical_notes,
  dr.created_at AS recorded_at
FROM donation_records dr
JOIN donation_camps dc ON dc.id = dr.camp_id
JOIN organizer_profiles op ON op.user_id = dc.organizer_id
WHERE dr.completion_status = 'COMPLETED';
