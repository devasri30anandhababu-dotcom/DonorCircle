-- ============================================================================
-- DonorCircle – Emergency Donor Matching Stored Procedure (MySQL 8)
-- Finds active opt-in donors matching blood group & city for alert dispatch.
-- Returns minimal routing info; never exposes donor lists publicly.
-- ============================================================================

USE donorcircle_db;

DELIMITER $$

DROP PROCEDURE IF EXISTS sp_find_matching_emergency_donors$$

CREATE PROCEDURE sp_find_matching_emergency_donors(
  IN p_blood_group VARCHAR(4),
  IN p_city VARCHAR(100)
)
BEGIN
  SELECT
    u.id AS donor_user_id,
    dp.blood_group,
    dp.city,
    dp.area,
    dp.emergency_alerts_enabled
  FROM users u
  JOIN donor_profiles dp ON dp.user_id = u.id
  WHERE u.role = 'DONOR'
    AND u.account_status = 'ACTIVE'
    AND dp.emergency_alerts_enabled = 1
    AND dp.blood_group = p_blood_group
    AND LOWER(dp.city) = LOWER(p_city)
  ORDER BY u.id ASC;
END$$

DELIMITER ;
