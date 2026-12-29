-- ============================================================================
-- DonorCircle – Expire Overdue Emergency Requests Procedure (MySQL 8)
-- Transitions approved or pending requests past required_date to EXPIRED.
-- Intended for scheduled daily maintenance or manual Admin invocation.
-- ============================================================================

USE donorcircle_db;

DELIMITER $$

DROP PROCEDURE IF EXISTS sp_expire_overdue_emergency_requests$$

CREATE PROCEDURE sp_expire_overdue_emergency_requests(
  OUT p_expired_count INT
)
BEGIN
  UPDATE emergency_blood_requests
  SET status = 'EXPIRED',
      review_notes = CONCAT(
        COALESCE(review_notes, ''),
        IF(COALESCE(review_notes, '') = '', '', ' | '),
        'Auto-expired past required_date'
      )
  WHERE status IN ('PENDING_VERIFICATION', 'APPROVED')
    AND required_date < CURDATE();

  SET p_expired_count = ROW_COUNT();
END$$

DELIMITER ;
