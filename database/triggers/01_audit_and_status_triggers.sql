-- ============================================================================
-- DonorCircle – Audit & Status Triggers (MySQL 8)
-- Writes immutable activity_history rows when camps or donations change state.
-- ============================================================================

USE donorcircle_db;

DELIMITER $$

DROP TRIGGER IF EXISTS trg_camp_status_audit$$
CREATE TRIGGER trg_camp_status_audit
AFTER UPDATE ON donation_camps
FOR EACH ROW
BEGIN
  IF OLD.status <> NEW.status THEN
    INSERT INTO activity_history (
      user_id, actor_role, actor_name, action, entity_type, entity_id, details
    ) VALUES (
      NEW.reviewed_by_user_id,
      'SYSTEM',
      'Database Trigger',
      'CAMP_STATUS_CHANGED',
      'donation_camps',
      NEW.id,
      CONCAT('Status changed from ', OLD.status, ' to ', NEW.status, ' for camp: ', NEW.title)
    );
  END IF;
END$$

DROP TRIGGER IF EXISTS trg_donation_record_audit$$
CREATE TRIGGER trg_donation_record_audit
AFTER INSERT ON donation_records
FOR EACH ROW
BEGIN
  INSERT INTO activity_history (
    user_id, actor_role, actor_name, action, entity_type, entity_id, details
  ) VALUES (
    NEW.recorded_by_user_id,
    'ORGANIZER',
    'Database Trigger',
    'DONATION_RECORDED',
    'donation_records',
    NEW.id,
    CONCAT('Outcome ', NEW.completion_status, ' recorded for registration #', NEW.registration_id)
  );
END$$

DELIMITER ;
