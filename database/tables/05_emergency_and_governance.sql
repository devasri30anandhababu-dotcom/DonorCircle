-- ============================================================================
-- DonorCircle – Module 05: Emergency, Notifications, Complaints & Audit Tables
-- Covers urgent blood alerts, voluntary responses, messaging & audit logging.
-- ============================================================================

USE donorcircle_db;

CREATE TABLE IF NOT EXISTS emergency_blood_requests (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  created_by_user_id BIGINT NOT NULL,
  organization_name VARCHAR(180) NOT NULL,
  required_blood_group ENUM('A+','A-','B+','B-','AB+','AB-','O+','O-') NOT NULL,
  units_needed INT NOT NULL DEFAULT 1,
  city VARCHAR(100) NOT NULL,
  required_date DATE NOT NULL,
  urgency ENUM('STANDARD','HIGH','CRITICAL') NOT NULL DEFAULT 'HIGH',
  status ENUM('PENDING_VERIFICATION','APPROVED','REJECTED','FULFILLED','EXPIRED') NOT NULL DEFAULT 'PENDING_VERIFICATION',
  contact_instructions TEXT NOT NULL,
  clinical_reference VARCHAR(120) NULL,
  review_notes TEXT NULL,
  verified_by_user_id BIGINT NULL,
  verified_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_emg_status_group_city (status, required_blood_group, city),
  INDEX idx_emg_date (required_date),
  CONSTRAINT fk_emg_creator FOREIGN KEY (created_by_user_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_emg_verifier FOREIGN KEY (verified_by_user_id) REFERENCES users(id)
    ON DELETE SET NULL,
  CONSTRAINT chk_emg_units CHECK (units_needed > 0)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS emergency_responses (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  request_id BIGINT NOT NULL,
  donor_id BIGINT NOT NULL,
  availability_note TEXT NULL,
  status ENUM('VOLUNTEERED','WITHDRAWN','ACKNOWLEDGED') NOT NULL DEFAULT 'VOLUNTEERED',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_emg_resp (request_id, donor_id),
  INDEX idx_emg_resp_donor (donor_id),
  CONSTRAINT fk_emgr_request FOREIGN KEY (request_id) REFERENCES emergency_blood_requests(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_emgr_donor FOREIGN KEY (donor_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  type ENUM(
    'CAMP_REGISTRATION','REGISTRATION_APPROVED','REGISTRATION_REJECTED',
    'CAMP_UPDATED','CAMP_CANCELLED','DONATION_COMPLETED',
    'EMERGENCY_REQUEST','ORGANIZER_APPROVED','ORGANIZER_REJECTED',
    'COMPLAINT_UPDATE'
  ) NOT NULL,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  reference_type VARCHAR(50) NULL,
  reference_id BIGINT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notif_user_read (user_id, is_read, created_at),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS complaints (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  submitted_by_user_id BIGINT NULL,
  reporter_name VARCHAR(150) NOT NULL,
  reporter_email VARCHAR(190) NOT NULL,
  category VARCHAR(80) NOT NULL,
  subject VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  status ENUM('OPEN','IN_PROGRESS','RESOLVED','REJECTED') NOT NULL DEFAULT 'OPEN',
  resolution_notes TEXT NULL,
  handled_by_user_id BIGINT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_complaints_status (status, created_at),
  CONSTRAINT fk_cmp_user FOREIGN KEY (submitted_by_user_id) REFERENCES users(id)
    ON DELETE SET NULL,
  CONSTRAINT fk_cmp_handler FOREIGN KEY (handled_by_user_id) REFERENCES users(id)
    ON DELETE SET NULL
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS activity_history (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NULL,
  actor_role VARCHAR(30) NULL,
  actor_name VARCHAR(150) NOT NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(60) NULL,
  entity_id BIGINT NULL,
  details TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_act_created (created_at),
  INDEX idx_act_action (action),
  CONSTRAINT fk_act_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE SET NULL
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
