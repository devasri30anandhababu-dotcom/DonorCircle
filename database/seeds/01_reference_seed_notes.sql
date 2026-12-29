-- ============================================================================
-- DonorCircle – Supplemental Local Test Scenario Seed (MySQL 8)
-- Optional non-sensitive sample registration, response & complaint rows.
-- Run ONLY in local development after database/sample-data.sql.
-- ============================================================================

USE donorcircle_db;

-- Sample pending camp registration for Meera Krishnan at Adyar Civic Hall drive
INSERT IGNORE INTO camp_registrations (camp_id, donor_id, registration_code, status, donor_notes)
SELECT
  dc.id,
  u.id,
  'DC-REG-LOCAL-1001',
  'APPROVED',
  'Available for morning slot 09:30 AM.'
FROM donation_camps dc
JOIN users u ON u.email = 'meera.krishnan@example.org'
WHERE dc.title = 'Adyar Civic Hall Voluntary Blood Drive'
LIMIT 1;

-- Sample voluntary emergency response for the verified O- request
INSERT IGNORE INTO emergency_responses (request_id, donor_id, availability_note, status)
SELECT
  ebr.id,
  u.id,
  'Can reach hospital blood bank after 5:00 PM if still required.',
  'VOLUNTEERED'
FROM emergency_blood_requests ebr
JOIN users u ON u.email = 'priya.sundaram@example.org'
WHERE ebr.clinical_reference = 'MGH-EMG-2026-412'
LIMIT 1;

-- Sample support inquiry for Admin complaint queue testing
INSERT INTO complaints (
  submitted_by_user_id, reporter_name, reporter_email,
  category, subject, description, status
)
SELECT
  u.id,
  u.full_name,
  u.email,
  'Schedule',
  'Request to clarify parking access at Adyar Auditorium',
  'Please include entrance gate guidance in the camp instructions.',
  'OPEN'
FROM users u
WHERE u.email = 'arjun.nair@example.org'
  AND NOT EXISTS (
    SELECT 1 FROM complaints WHERE subject = 'Request to clarify parking access at Adyar Auditorium'
  );
