-- ============================================================================
-- DonorCircle – Donor Dashboard Queries (MySQL 8)
-- Reference parameterized queries mapped to /api/donor/* endpoints.
-- Replace :param placeholders with bound prepared statement parameters.
-- ============================================================================

USE donorcircle_db;

-- 1. Upcoming approved camps in the donor's city
SELECT
  id, title, camp_date, start_time, end_time,
  venue_name, city, max_capacity, remaining_slots, organization_name
FROM vw_public_camp_summary
WHERE LOWER(city) = LOWER(:city)
ORDER BY camp_date ASC, start_time ASC;

-- 2. Authenticated donor's own camp registrations
SELECT
  registration_id, registration_code, registration_status,
  attendance_marked, camp_id, camp_title, camp_date, venue_name, city
FROM vw_donor_registrations
WHERE donor_id = :donor_id
ORDER BY registered_at DESC;

-- 3. Authenticated donor's medically verified donation history
SELECT
  record_id, camp_title, organization_name, city,
  donation_date, screening_outcome, completion_status
FROM vw_donor_verified_history
WHERE donor_id = :donor_id
ORDER BY donation_date DESC;

-- 4. Unread notifications for authenticated donor
SELECT id, type, title, message, reference_type, reference_id, created_at
FROM notifications
WHERE user_id = :donor_id AND is_read = 0
ORDER BY created_at DESC
LIMIT 25;
