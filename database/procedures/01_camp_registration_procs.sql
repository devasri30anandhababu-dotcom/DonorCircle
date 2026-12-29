-- ============================================================================
-- DonorCircle – Camp Registration Stored Procedure (MySQL 8)
-- Atomically checks camp approval status & capacity before creating a slot.
-- ============================================================================

USE donorcircle_db;

DELIMITER $$

DROP PROCEDURE IF EXISTS sp_register_donor_for_camp$$

CREATE PROCEDURE sp_register_donor_for_camp(
  IN p_camp_id BIGINT,
  IN p_donor_id BIGINT,
  IN p_registration_code VARCHAR(40),
  IN p_donor_notes TEXT
)
BEGIN
  DECLARE v_status VARCHAR(30);
  DECLARE v_capacity INT DEFAULT 0;
  DECLARE v_active_count INT DEFAULT 0;
  DECLARE v_existing_id BIGINT DEFAULT NULL;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;

  SELECT status, max_capacity
    INTO v_status, v_capacity
  FROM donation_camps
  WHERE id = p_camp_id
  FOR UPDATE;

  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Donation camp not found.';
  END IF;

  IF v_status <> 'APPROVED' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Registrations are allowed only for APPROVED camps.';
  END IF;

  SELECT id INTO v_existing_id
  FROM camp_registrations
  WHERE camp_id = p_camp_id AND donor_id = p_donor_id
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Donor is already registered for this camp.';
  END IF;

  SELECT COUNT(*) INTO v_active_count
  FROM camp_registrations
  WHERE camp_id = p_camp_id
    AND status IN ('PENDING', 'APPROVED', 'COMPLETED');

  IF v_active_count >= v_capacity THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Camp has reached maximum donor capacity.';
  END IF;

  INSERT INTO camp_registrations (
    camp_id, donor_id, registration_code, status, donor_notes
  ) VALUES (
    p_camp_id, p_donor_id, p_registration_code, 'PENDING', p_donor_notes
  );

  COMMIT;
END$$

DELIMITER ;
