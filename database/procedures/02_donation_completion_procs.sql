-- ============================================================================
-- DonorCircle – Donation Completion Stored Procedure (MySQL 8)
-- Records a medically verified donation outcome and syncs registration state.
-- ============================================================================

USE donorcircle_db;

DELIMITER $$

DROP PROCEDURE IF EXISTS sp_complete_donation$$

CREATE PROCEDURE sp_complete_donation(
  IN p_registration_id BIGINT,
  IN p_recorded_by_user_id BIGINT,
  IN p_donation_date DATE,
  IN p_screening_outcome VARCHAR(255),
  IN p_completion_status VARCHAR(20),
  IN p_medical_notes TEXT
)
BEGIN
  DECLARE v_camp_id BIGINT;
  DECLARE v_donor_id BIGINT;
  DECLARE v_reg_status VARCHAR(20);

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;

  SELECT camp_id, donor_id, status
    INTO v_camp_id, v_donor_id, v_reg_status
  FROM camp_registrations
  WHERE id = p_registration_id
  FOR UPDATE;

  IF v_camp_id IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Camp registration not found.';
  END IF;

  IF v_reg_status NOT IN ('APPROVED', 'COMPLETED') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only APPROVED registrations can record a donation outcome.';
  END IF;

  INSERT INTO donation_records (
    registration_id, camp_id, donor_id, recorded_by_user_id,
    donation_date, screening_outcome, completion_status, medical_notes
  ) VALUES (
    p_registration_id, v_camp_id, v_donor_id, p_recorded_by_user_id,
    p_donation_date, p_screening_outcome, p_completion_status, p_medical_notes
  );

  IF p_completion_status = 'COMPLETED' THEN
    UPDATE camp_registrations
    SET status = 'COMPLETED',
        attendance_marked = 1,
        reviewed_by_user_id = p_recorded_by_user_id,
        reviewed_at = NOW()
    WHERE id = p_registration_id;
  END IF;

  COMMIT;
END$$

DELIMITER ;
