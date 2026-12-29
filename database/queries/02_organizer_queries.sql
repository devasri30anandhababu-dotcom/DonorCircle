-- ============================================================================
-- DonorCircle – Organizer Dashboard Queries (MySQL 8)
-- Reference parameterized queries mapped to /api/organizer/* endpoints.
-- Always enforce organizer ownership with organizer_id = :organizer_id.
-- ============================================================================

USE donorcircle_db;

-- 1. Organizer camp summary metrics
SELECT
  camp_id, title, city, camp_date, status, max_capacity,
  total_registrations, pending_registrations, approved_registrations,
  attended_count, completed_donations, occupancy_percent
FROM vw_organizer_camp_metrics
WHERE organizer_id = :organizer_id
ORDER BY camp_date DESC;

-- 2. Registered donors list for a camp owned by the organizer
SELECT
  cr.id AS registration_id,
  cr.registration_code,
  cr.status,
  cr.attendance_marked,
  u.full_name,
  dp.blood_group,
  dp.city,
  dp.area,
  cr.created_at
FROM camp_registrations cr
JOIN donation_camps dc ON dc.id = cr.camp_id
JOIN users u ON u.id = cr.donor_id
JOIN donor_profiles dp ON dp.user_id = cr.donor_id
WHERE cr.camp_id = :camp_id
  AND dc.organizer_id = :organizer_id
ORDER BY cr.created_at ASC;

-- 3. Camp-wise completion conversion report
SELECT
  dc.id AS camp_id,
  dc.title,
  COUNT(DISTINCT cr.id) AS total_registered,
  COUNT(DISTINCT CASE WHEN cr.attendance_marked = 1 THEN cr.id END) AS attended,
  COUNT(DISTINCT CASE WHEN dr.completion_status = 'COMPLETED' THEN dr.id END) AS completed
FROM donation_camps dc
LEFT JOIN camp_registrations cr ON cr.camp_id = dc.id
LEFT JOIN donation_records dr ON dr.camp_id = dc.id
WHERE dc.organizer_id = :organizer_id
GROUP BY dc.id, dc.title
ORDER BY dc.camp_date DESC;
