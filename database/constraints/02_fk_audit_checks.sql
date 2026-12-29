-- ============================================================================
-- DonorCircle – Foreign Key Integrity Audit Queries (MySQL 8)
-- Read-only checks confirming zero orphaned rows and cataloged FK constraints.
-- ============================================================================

USE donorcircle_db;

-- 1. List all foreign key relationships defined in donorcircle_db
SELECT
  TABLE_NAME,
  CONSTRAINT_NAME,
  COLUMN_NAME,
  REFERENCED_TABLE_NAME,
  REFERENCED_COLUMN_NAME
FROM information_schema.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = 'donorcircle_db'
  AND REFERENCED_TABLE_NAME IS NOT NULL
ORDER BY TABLE_NAME, CONSTRAINT_NAME;

-- 2. Verify all donor_profiles link to a valid DONOR user account
SELECT dp.id, dp.user_id, u.role
FROM donor_profiles dp
LEFT JOIN users u ON u.id = dp.user_id
WHERE u.id IS NULL OR u.role <> 'DONOR';

-- 3. Verify all organizer_profiles link to a valid ORGANIZER user account
SELECT op.id, op.user_id, u.role
FROM organizer_profiles op
LEFT JOIN users u ON u.id = op.user_id
WHERE u.id IS NULL OR u.role <> 'ORGANIZER';

-- 4. Verify all donation_records match their camp_registration donor & camp
SELECT dr.id, dr.registration_id, dr.camp_id, cr.camp_id AS reg_camp_id,
       dr.donor_id, cr.donor_id AS reg_donor_id
FROM donation_records dr
JOIN camp_registrations cr ON cr.id = dr.registration_id
WHERE dr.camp_id <> cr.camp_id OR dr.donor_id <> cr.donor_id;
