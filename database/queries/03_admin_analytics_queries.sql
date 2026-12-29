-- ============================================================================
-- DonorCircle – Admin Analytics Queries (MySQL 8)
-- Powers database-driven charts on the Admin dashboard (/api/admin/reports).
-- ============================================================================

USE donorcircle_db;

-- 1. Registered active donor distribution by blood group
SELECT
  dp.blood_group,
  COUNT(*) AS donor_count
FROM donor_profiles dp
JOIN users u ON u.id = dp.user_id
WHERE u.account_status = 'ACTIVE'
GROUP BY dp.blood_group
ORDER BY dp.blood_group;

-- 2. Monthly verified donations over the last 12 months
SELECT
  DATE_FORMAT(donation_date, '%Y-%m') AS month_key,
  COUNT(*) AS completed_donations
FROM donation_records
WHERE completion_status = 'COMPLETED'
  AND donation_date >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
GROUP BY DATE_FORMAT(donation_date, '%Y-%m')
ORDER BY month_key ASC;

-- 3. City-wise approved camps & completed donations
SELECT
  dc.city,
  COUNT(DISTINCT dc.id) AS approved_camps,
  COUNT(DISTINCT dr.id) AS completed_donations
FROM donation_camps dc
LEFT JOIN donation_records dr
  ON dr.camp_id = dc.id
 AND dr.completion_status = 'COMPLETED'
WHERE dc.status IN ('APPROVED', 'COMPLETED')
GROUP BY dc.city
ORDER BY completed_donations DESC, approved_camps DESC;

-- 4. Support complaints summary by status
SELECT status, COUNT(*) AS ticket_count
FROM complaints
GROUP BY status
ORDER BY ticket_count DESC;
